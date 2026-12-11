import { createClient, studionet } from "./vendor/genlayer.js";

const ADDRESS = (window.SHIPCHECK_ADDRESS || "").trim();
const $ = (s) => document.querySelector(s);
const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const CHECKS = [
  ["repo_public", "Repo opens publicly", "Make the repository public, and open it in a private window to confirm."],
  ["on_main_branch", "Commit is on the main branch", "Push your work to the default branch and inspect one of its latest commits."],
  ["readme", "README explains the project", "Add a README.md at the top of the repo with at least 300 characters."],
  ["contract_file", "Contract file found", "Check the file path. The file must define a gl.Contract class."],
  ["pinned_runner", "Runner version pinned", "Use the full py-genlayer hash in the Depends line, not test or latest."],
  ["uses_consensus", "Uses GenLayer consensus", "The contract should use gl.nondet or gl.eq_principle for something central."],
  ["tests", "Tests included", "Add a test file with at least one test function."],
  ["address_in_readme", "Address listed in README", "Write the deployed contract address in your README, then commit."],
  ["site_live", "Website shows content", "Open your site in a private window and make sure text appears."],
];
const VERDICT = { READY: "Cleared", FIX_NEEDED: "Held", INCOMPLETE: "Re-check" };
const WORD = { PASS: "Passed", FAIL: "Fix", RETRY: "Retry", SUPPORTED: "Found", NOT_FOUND: "Not found" };

let account = null, provider = null;
const reader = createClient({ chain: studionet });
const read = (functionName, args = []) => reader.readContract({ address: ADDRESS, functionName, args });

function say(text, bad = false) { const m = $("#msg"); m.textContent = text; m.className = bad ? "bad" : ""; }

function drawShip(checks = {}) {
  $("#ship").innerHTML = CHECKS.map(([id, name]) =>
    `<div class="box ${esc(checks[id] || "")}">${esc(name)}${checks[id] ? ": " + esc(WORD[checks[id]] || "") : ""}</div>`).join("");
}

// Wallets announce themselves (EIP-6963); fall back to window.ethereum.
const wallets = new Map();
window.addEventListener("eip6963:announceProvider", (e) => wallets.set(e.detail.info.name, e.detail.provider));
window.dispatchEvent(new Event("eip6963:requestProvider"));

function pickWallet() {
  if (wallets.size < 2) return Promise.resolve([...wallets.values()][0] || window.ethereum);
  return new Promise((done) => {
    const d = document.createElement("dialog");
    d.innerHTML = "<h3>Choose a wallet</h3>";
    for (const [name, p] of wallets) {
      const b = document.createElement("button");
      b.className = "btn"; b.style.margin = "6px"; b.textContent = name;
      b.onclick = () => { d.close(); d.remove(); done(p); };
      d.append(b);
    }
    d.oncancel = () => { d.remove(); done(null); };
    document.body.append(d); d.showModal();
  });
}

async function connect() {
  provider = await pickWallet();
  if (!provider) throw new Error("No wallet found. Install MetaMask or Rabby, then reload.");
  const [first] = await provider.request({ method: "eth_requestAccounts" });
  const chainId = "0x" + studionet.id.toString(16);
  if ((await provider.request({ method: "eth_chainId" })).toLowerCase() !== chainId) {
    try {
      await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId }] });
    } catch {
      await provider.request({ method: "wallet_addEthereumChain", params: [{
        chainId, chainName: studionet.name, nativeCurrency: studionet.nativeCurrency, rpcUrls: studionet.rpcUrls.default.http }] });
    }
  }
  account = first;
  $("#connect").textContent = first.slice(0, 6) + "…" + first.slice(-4);
}

async function faucet() {
  try {
    if (!account) await connect();
    const res = await fetch(studionet.rpcUrls.default.http[0], { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "sim_fundAccount", params: [account, 1e19] }) });
    const out = await res.json();
    if (out.error) throw new Error(out.error.message);
    say("10 test GEN sent to your wallet.");
  } catch (e) { say("Could not get test GEN: " + e.message, true); }
}

const repoName = (v) => v.trim().replace(/^https?:\/\/(www\.)?github\.com\//i, "").replace(/\/+$/, "").replace(/\.git$/, "").split("/").slice(0, 2).join("/");

async function fill() {
  const repo = repoName($("#repo").value);
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) return say("Paste your GitHub repository link first.", true);
  say("Reading your repository…");
  try {
    const api = "https://api.github.com/repos/" + repo;
    const commits = await fetch(api + "/commits?per_page=1");
    if (commits.status === 404) throw new Error("GitHub says this repo does not exist or is not public.");
    if (!commits.ok) throw new Error("GitHub is busy. Type the details by hand.");
    const sha = (await commits.json())[0].sha;
    $("#commit").value = sha;
    const tree = await (await fetch(`${api}/git/trees/${sha}?recursive=1`)).json();
    const py = (tree.tree || []).map((f) => f.path).filter((p) => /\.(py|js|ts)$/.test(p) && !/node_modules|vendor|dist\//.test(p));
    $("#files").innerHTML = py.map((p) => `<option value="${esc(p)}">`).join("");
    const test = py.find((p) => /(^|\/)test_[^/]*\.py$|\.(test|spec)\.[jt]s$/.test(p));
    const contract = py.find((p) => p.endsWith(".py") && /contract/i.test(p) && !/test/i.test(p)) || py.find((p) => p.endsWith(".py") && !/test|setup/i.test(p));
    if (contract) $("#cpath").value = contract;
    if (test) $("#tpath").value = test;
    // The README usually names the deployed contract and the website.
    const res = await fetch(`https://raw.githubusercontent.com/${repo}/${sha}/README.md`).catch(() => null);
    const found = fromReadme(res && res.ok ? await res.text() : "");
    $("#addr").value = found.address;
    $("#site").value = found.site;
    const missing = [!found.address && "contract address", !found.site && "website"].filter(Boolean);
    say(missing.length
      ? `Your README does not show the ${missing.join(" or ")}. Type it in, then add your features.`
      : "Filled from your repository. Check the details, then write your features.");
  } catch (e) { say(e.message, true); }
}

function fromReadme(text) {
  const addresses = text.split("\n").flatMap((line) =>
    (line.match(/\b0x[0-9a-fA-F]{40}\b/g) || []).map((a) => ({ a, named: /contract/i.test(line) })));
  const links = text.match(/https:\/\/[\w.-]+\.(vercel\.app|netlify\.app|github\.io|pages\.dev|onrender\.com)[\w./%-]*/gi) || [];
  return {
    address: (addresses.find((x) => x.named) || addresses[0] || {}).a || "",
    site: (links[0] || "").replace(/\.+$/, ""),
  };
}

let timer = null;
function waiting(on) {
  clearInterval(timer);
  $("#wait").hidden = !on;
  $("#submit").disabled = on;
  if (!on) return;
  const start = Date.now();
  timer = setInterval(() => {
    const s = Math.floor((Date.now() - start) / 1000);
    $("#clock").textContent = Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
    $("#arc").style.strokeDashoffset = 326.7 * (1 - Math.min(s / 180, 0.97));
  }, 1000);
}

function formValues() {
  const v = {
    repo: repoName($("#repo").value), commit: $("#commit").value.trim().toLowerCase(),
    cpath: $("#cpath").value.trim(), tpath: $("#tpath").value.trim(), addr: $("#addr").value.trim(),
    site: $("#site").value.trim(), claims: [...document.querySelectorAll(".claim")].map((i) => i.value.trim()).filter(Boolean),
  };
  if (!/^[\w.-]+\/[\w.-]+$/.test(v.repo)) throw new Error("Enter your GitHub repository link.");
  if (!/^[0-9a-f]{40}$/.test(v.commit)) throw new Error("The commit id must be 40 characters. Press Fill details.");
  if (!v.cpath || !v.tpath) throw new Error("Enter the contract file and the test file.");
  if (!/^0x[0-9a-fA-F]{40}$/.test(v.addr)) throw new Error("The contract address must be 0x followed by 40 characters.");
  if (!/^https:\/\//.test(v.site)) throw new Error("The website must start with https://");
  if (!v.claims.length || v.claims.some((c) => c.length < 10)) throw new Error("Write at least one feature, 10 characters or longer.");
  return v;
}

async function submit(event) {
  event.preventDefault();
  try {
    if (!ADDRESS) throw new Error("No contract address in config.js yet.");
    const v = formValues();
    say("");
    if (!account) await connect();
    waiting(true);
    $("#stage").textContent = "Approve the transaction in your wallet";
    const before = Number(await read("get_latest_for_repo", [v.repo]));
    const client = createClient({ chain: studionet, account, provider });
    const call = { address: ADDRESS, functionName: "check_project", value: 0n,
      args: [v.repo, v.commit, v.cpath, v.tpath, v.addr, v.site, JSON.stringify(v.claims)] };
    const fee = await client.estimateTransactionFees();
    const hash = await client.writeContract({ ...call, fees: { distribution: fee.distribution, feeValue: fee.feeValue } });
    $("#stage").textContent = "Validators are inspecting. This can take a few minutes.";
    // The report appearing on chain is the only success signal we trust.
    for (let i = 0; i < 90; i++) {
      await new Promise((r) => setTimeout(r, 5000));
      const tx = await client.getTransaction({ hash }).catch(() => null);
      if (tx && (["UNDETERMINED", "CANCELED"].includes(tx.statusName) || tx.txExecutionResultName === "FINISHED_WITH_ERROR"))
        throw new Error("The validators did not accept this inspection (" + (tx.statusName || "error") + "). Check your details and inspect again.");
      const id = Number(await read("get_latest_for_repo", [v.repo]));
      if (id > before) {
        const report = JSON.parse(await read("get_report", [id]));
        if (report.commit === v.commit && report.requester.toLowerCase() === account.toLowerCase()) {
          waiting(false); show(report); refresh(); return;
        }
      }
    }
    throw new Error("No report yet. Look up transaction " + hash + " in GenLayer Studio. If it is Undetermined or has an error, inspect again.");
  } catch (e) {
    waiting(false);
    say(e.shortMessage || e.message || String(e), true);
  }
}

function show(r) {
  const el = $("#report");
  const link = location.origin + location.pathname + "?report=" + r.id;
  el.hidden = false;
  el.innerHTML = `<h2>Inspection report #${esc(r.id)}</h2>
  <div class="manifest ${esc(r.verdict)}">
    <div class="stamp">${esc(VERDICT[r.verdict] || r.verdict)}</div>
    <h3>${esc(r.repo)}</h3>
    <p class="meta">Commit <code>${esc(r.commit)}</code><br>Checked ${esc(String(r.checked_at).slice(0, 16).replace("T", " "))} UTC<br>
    ${r.owner_verified ? "Owner verified by shipcheck.txt" : "Owner not verified"}${r.previous_id ? `<br><a href="?report=${esc(r.previous_id)}">Earlier report #${esc(r.previous_id)}</a>` : ""}</p>
    <ul class="checks">${CHECKS.map(([id, name, fix]) => {
      const s = r.checks[id];
      const note = s === "FAIL" ? fix : s === "RETRY" ? "The page could not be read this time. Inspect again later." : "";
      return `<li><span class="tag ${esc(s)}">${esc(WORD[s] || s)}</span><span><b>${esc(name)}</b>${note ? "<br>" + esc(note) : ""}</span></li>`;
    }).join("")}${r.claims.map((c) => `<li><span class="tag ${esc(c.verdict)}">${esc(WORD[c.verdict] || c.verdict)}</span>
      <span><b>${esc(c.claim)}</b><br>${c.quote ? "<code>" + esc(c.quote) + "</code>" : "No line of code was accepted as proof."}</span></li>`).join("")}</ul>
    <button class="btn" id="copy">Copy report link</button>
  </div>`;
  $("#copy").onclick = async () => {
    try { await navigator.clipboard.writeText(link); $("#copy").textContent = "Link copied"; }
    catch { prompt("Copy this link", link); }
  };
  drawShip(r.checks);
  el.scrollIntoView();
}

async function refresh() {
  const stats = JSON.parse(await read("get_stats"));
  for (const k of ["reports", "repos", "wallets"]) $("#s-" + k).textContent = stats[k];
  const list = JSON.parse(await read("get_recent", [10]));
  if (list.length) $("#recent").innerHTML = list.map((r) =>
    `<li><a href="?report=${esc(r.id)}">#${esc(r.id)} ${esc(r.repo)}</a><span class="tag ${r.verdict === "READY" ? "PASS" : r.verdict === "FIX_NEEDED" ? "FAIL" : "RETRY"}">${esc(VERDICT[r.verdict])}</span></li>`).join("");
}

drawShip();
$("#connect").onclick = () => connect().catch((e) => say(e.message, true));
$("#faucet").onclick = faucet;
$("#fill").onclick = fill;
$("#form").onsubmit = submit;
if (!ADDRESS) $("#setup").hidden = false;
else {
  $("#foot-contract").innerHTML = `Contract on GenLayer Studio network: <code>${esc(ADDRESS)}</code>`;
  (async () => {
    await refresh();
    const id = Number(new URLSearchParams(location.search).get("report"));
    if (id > 0) { const raw = await read("get_report", [id]); if (raw) show(JSON.parse(raw)); }
  })().catch(() => say("Could not reach GenLayer Studio. Reload in a minute.", true));
}
