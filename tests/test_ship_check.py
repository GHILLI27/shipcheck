import json
from pathlib import Path
import pytest

CONTRACT = str(Path(__file__).resolve().parents[1] / "contract" / "ship_check.py")
REPO, SHA, ADDR = "alice/app", "a" * 40, "0x" + "Ab" * 20
SITE = "https://app.example.com"
SOURCE = '''# { "Depends": "py-genlayer:1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6" }
from genlayer import *
class App(gl.Contract):
    def pay(self, who):
        self.balances[who] = self.balances[who] + 1
    def look(self):
        return gl.nondet.web.get("https://x.y")
    # refund_everyone_automatically_now()
'''
README = "# App\n" + "word " * 100 + ADDR
CLAIMS = ["Users can be paid a balance"]
QUOTE = "self.balances[who] = self.balances[who] + 1"


def ok(body, status=200):
    return {"status": status, "body": body}


def mock(vm, readme=README, source=SOURCE, verdict="SUPPORTED", quote=QUOTE,
         repo_status=200, history=SHA, src_status=200, proof=None, site="Welcome " * 30, tests="def test_pay():\n pass"):
    vm.clear_mocks()
    vm.mock_web(r"commits/HEAD\.atom$", ok("<id>tag:github.com,2008:Grit::Commit/" + history + "</id>"))
    vm.mock_web(r"https://github\.com/", ok("repo", repo_status))
    vm.mock_web(r"README\.md$", ok(readme))
    vm.mock_web(r"test_app\.py$", ok(tests))
    vm.mock_web(r"/app\.py$", ok(source, src_status))
    vm.mock_web(r"shipcheck\.txt$", ok(proof or "", 200 if proof else 404))
    vm.mock_web(r"app\.example\.com", ok(site))
    vm.mock_llm(r"features that its author claims",
                json.dumps({"results": [{"verdict": verdict, "quote": quote}]}))


def run(c, claims=CLAIMS, repo=REPO, sha=SHA, path="app.py", site=SITE):
    c.check_project(repo, sha, path, "test_app.py", ADDR, site, json.dumps(claims))
    return json.loads(c.get_report(int(json.loads(c.get_stats())["reports"])))


@pytest.fixture
def c(direct_deploy):
    return direct_deploy(CONTRACT)


def test_ready(direct_vm, c):
    mock(direct_vm)
    r = run(c)
    assert r["verdict"] == "READY", r
    assert r["claims"][0]["quote"] == QUOTE and r["owner_verified"] is False
    assert json.loads(c.get_stats()) == {"reports": 1, "wallets": 1, "repos": 1}


def test_invented_quote_is_rejected(direct_vm, c):
    mock(direct_vm, quote="self.refund_all_users_now()")
    r = run(c)
    assert r["verdict"] == "FIX_NEEDED" and r["claims"][0]["verdict"] == "NOT_FOUND"


def test_comment_is_not_proof(direct_vm, c):
    mock(direct_vm, quote="refund_everyone_automatically_now()")
    assert run(c)["claims"][0]["verdict"] == "NOT_FOUND"


def test_private_repo_fails(direct_vm, c):
    mock(direct_vm, repo_status=404)
    r = run(c)
    assert r["checks"]["repo_public"] == "FAIL" and r["verdict"] == "FIX_NEEDED"


def test_rate_limit_is_retry_not_fail(direct_vm, c):
    mock(direct_vm, src_status=429)
    r = run(c)
    assert r["verdict"] == "INCOMPLETE"
    assert r["checks"]["contract_file"] == "RETRY" and r["claims"][0]["verdict"] == "RETRY"


def test_missing_address_test_runner_and_tests(direct_vm, c):
    bad = SOURCE.replace("1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6", "test")
    mock(direct_vm, readme="x" * 400, source=bad, tests="nothing here")
    k = run(c)["checks"]
    assert (k["address_in_readme"], k["pinned_runner"], k["tests"]) == ("FAIL", "FAIL", "FAIL")


def test_owner_badge_and_history(direct_vm, c):
    mock(direct_vm)
    first = run(c)
    mock(direct_vm, proof="wallet: " + first["requester"])
    second = run(c)
    assert second["owner_verified"] is True and second["previous_id"] == 1
    assert c.get_latest_for_repo("Alice/App") == 2
    assert [x["id"] for x in json.loads(c.get_recent(5))] == [2, 1]
    assert json.loads(c.get_stats()) == {"reports": 2, "wallets": 1, "repos": 1}


def test_bad_model_output_is_retry(direct_vm, c):
    mock(direct_vm)
    direct_vm.clear_mocks()
    mock(direct_vm, verdict="MAYBE")
    r = run(c)
    assert r["claims"][0]["verdict"] == "RETRY" and r["verdict"] == "INCOMPLETE"


def test_validator_agrees_and_disagrees(direct_vm, c):
    mock(direct_vm)
    run(c)
    assert direct_vm.run_validator() is True
    mock(direct_vm, verdict="NOT_FOUND")
    assert direct_vm.run_validator() is False
    mock(direct_vm, repo_status=404)
    assert direct_vm.run_validator() is False


def test_validator_rejects_forged_quote(direct_vm, c):
    mock(direct_vm)
    r = run(c)
    forged = {"checks": r["checks"], "owner": False,
              "claims": [{"verdict": "SUPPORTED", "quote": "totally invented line of code"}]}
    assert direct_vm.run_validator(leader_result=forged) is False


@pytest.mark.parametrize("kw", [
    {"repo": "https://github.com/a/b"}, {"sha": "abc123"}, {"path": "../secret"},
    {"site": "http://app.example.com"}, {"site": "https://127.0.0.1/x"},
    {"claims": []}, {"claims": ["short"]}, {"claims": ["long enough claim"] * 4},
])
def test_bad_input_rejected(direct_vm, c, kw):
    mock(direct_vm)
    with direct_vm.expect_revert("BAD_"):
        run(c, **kw)
    assert json.loads(c.get_stats())["reports"] == 0


def test_docstring_is_not_proof(direct_vm, c):
    src = SOURCE + '''    def noop(self):
        """sends every buyer a full refund"""
'''
    mock(direct_vm, source=src, quote="sends every buyer a full refund")
    assert run(c)["claims"][0]["verdict"] == "NOT_FOUND"


def test_fork_only_commit_is_held(direct_vm, c):
    mock(direct_vm, history="b" * 40)
    r = run(c)
    assert r["checks"]["on_main_branch"] == "FAIL" and r["verdict"] == "FIX_NEEDED"
