# ShipCheck - வழிகாட்டி (ஒரு step முடிச்சிட்டு அடுத்தது)

## STEP 1 - Zip-ஐ extract பண்ணுங்க
`ShipCheck.zip` -> right click -> Extract All -> `D:\` . Folder `D:\ShipCheck` ஆக இருக்கணும்.

## STEP 2 - Contract deploy
1. https://studio.genlayer.com திறங்க.
2. `D:\ShipCheck\contract\ship_check.py` file-ஐ add பண்ணுங்க.
3. Deploy (input எதுவும் இல்ல). Contract address-ஐ copy பண்ணுங்க.

## STEP 3 - GitHub repo
github.com/new -> GHILLI27 account -> Name: `shipcheck` -> Public -> வேற எதுவும் tick பண்ணாதீங்க -> Create.

## STEP 4 - ஒரே command (GitHub + Vercel)
PowerShell-ல (0x... இடத்துல உங்க address):

    powershell -ExecutionPolicy Bypass -File D:\ShipCheck\publish.ps1 -Address 0xCONTRACT -Wallet 0xYOURWALLET

Wallet = website-ல connect பண்ணப்போற wallet address.
கடைசில Vercel website link வரும்.

## STEP 5 - Test 1 (ShipCheck தன்னையே செக் பண்ணும்)
Website -> Connect wallet -> Get free test GEN -> repo link `https://github.com/GHILLI27/shipcheck` -> Fill details.
- Contract file: `contract/ship_check.py`
- Test file: `tests/test_ship_check.py`
- Address: உங்க contract address
- Website: உங்க Vercel link
- Feature 1: `Saves an inspection report for a GitHub repository`
- Feature 2: `Counts how many different wallets have run a check`

Start inspection. எதிர்பார்ப்பது: **Cleared**.

## STEP 6 - Test 2 (பொய் feature-ஐ பிடிக்குதா)
அதே விவரம், Feature 1 மட்டும்: `Pays every user a cash reward in USDC`
எதிர்பார்ப்பது: **Held**, அந்த feature "Not found".

## STEP 7 - Portal submit
STEP 5, 6 screenshot எடுத்து Claude-க்கு அனுப்புங்க. அப்புறம் form-க்கு text தருவார்.
