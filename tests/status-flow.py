"""Run only against a local Neighborline preview. Production identity is platform-owned."""
import base64, concurrent.futures, json, sys, urllib.request, urllib.error
from pathlib import Path
base=sys.argv[1] if len(sys.argv)>1 else "http://127.0.0.1:5173"
assert base.startswith(("http://127.0.0.1:","http://localhost:")), "Local test only"
def call(path,user=None,data=None,method=None):
    headers={"Origin":base}
    if user:headers.update({"oai-authenticated-user-id":user,"oai-authenticated-user-email":user+"@sites.test"})
    payload=json.dumps(data).encode() if data is not None else None
    if payload:headers["Content-Type"]="application/json"
    req=urllib.request.Request(base+"/api/"+path,data=payload,headers=headers,method=method)
    try:
        with urllib.request.urlopen(req,timeout=30) as r:return r.status,json.load(r)
    except urllib.error.HTTPError as e:
        raw=e.read().decode()
        try:result=json.loads(raw)
        except ValueError:result={"error":raw[:1500]}
        return e.code,result
photo="data:image/jpeg;base64,"+base64.b64encode(Path("public/images/chair.jpg").read_bytes()).decode()
payload={"title":"QA chair — local only","description":"A local test listing for ownership and status checks.","name":"Test owner","category":"furniture","kind":"offer","condition":"Good","area":"QA neighborhood","pickup":"Test handoff at a public place.","photos":[photo]}
assert call("listings",data=dict(payload,photos=[]))[0]==401,"Anonymous publishing must be rejected"
status,data=call("listings","owner",dict(payload,photos=[]));assert status==400,(status,data)
status,data=call("listings","owner",payload);assert status==201,(status,data);item=data["listing"];iid=item["id"]
assert item["mine"] and item["photos"] and item["status"]=="available"
assert not any(k in item for k in ["owner_id","email","recipient_id"]),"Private identifiers leaked"
assert any(x["id"]==iid for x in call("listings")[1]["listings"])
assert call("listings/"+iid,"stranger",{"status":"given"},"PATCH")[0]==403,"Another user changed ownership state"
assert call("listings/"+iid+"/requests","owner",{"name":"Owner","message":"Own item request"})[0]==400
for user in ["neighbor-a","neighbor-b"]:
    assert call("listings/"+iid+"/requests",user,{"name":user,"message":"I could collect this on Saturday.","needTitle":"One study chair"})[0]==200
assert any(x["id"]==iid for x in call("listings")[1]["listings"]),"An interest request removed the item"
incoming=call("mine","owner")[1]["incoming"];ids=[x["id"] for x in incoming if x["listingId"]==iid]
assert len(ids)==2
def reserve(rid):return call("listings/"+iid,"owner",{"status":"reserved","requestId":rid},"PATCH")[0]
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(reserve,ids))
assert sorted(results)==[200,409],("Reservation race",results)
assert all(x["id"]!=iid for x in call("listings")[1]["listings"]),"Reserved listing stayed public"
assert call("listings/"+iid+"/requests","late",{"name":"Late","message":"Is this still available?"})[0]==409
assert call("listings/"+iid,"owner",{"action":"handoff","notes":"Saturday 2pm, local library entrance."},"PATCH")[0]==200
a=call("mine","neighbor-a")[1]["requests"];b=call("mine","neighbor-b")[1]["requests"]
accepted=[r for r in a+b if r["listingId"]==iid and r["accepted"]]
not_accepted=[r for r in a+b if r["listingId"]==iid and not r["accepted"]]
assert len(accepted)==1 and accepted[0]["handoff"].startswith("Saturday")
assert not_accepted[0]["handoff"]=="","Pickup details leaked to unselected person"
assert call("listings/"+iid,"owner",{"status":"available"},"PATCH")[0]==200
assert any(x["id"]==iid for x in call("listings")[1]["listings"]),"Released listing did not return"
owned=next(x for x in call("mine","owner")[1]["listings"] if x["id"]==iid);assert owned["handoff"]=="","Reservation release did not clear private notes"
assert call("listings/"+iid,"owner",{"status":"given"},"PATCH")[0]==200
assert all(x["id"]!=iid for x in call("listings")[1]["listings"]),"Given item stayed public"
owned=next(x for x in call("mine","owner")[1]["listings"] if x["id"]==iid);assert owned["status"]=="given","Completed item missing from owner history"
assert call("listings/"+iid,"owner",{"status":"available"},"PATCH")[0]==409,"A given item was reactivated"
assert call("mine")[0]==401,"Anonymous owner history leaked"

print("PASS: photo posts, ownership, interest requests, reservation race, private pickup, release, completion, and history")
# One recipient may approach two donors for one explicitly named need.
donors=["slow-donor-a","fast-donor-b"]
items=[]
for donor in donors:
    st,result=call("listings",donor,dict(payload,title="QA chair from "+donor,name=donor))
    assert st==201,(st,result)
    items.append(result["listing"]["id"])
st,result=call("listings/"+items[0]+"/requests","same-recipient",{"name":"Recipient","message":"I need one chair, thank you.","needTitle":"Exactly one study chair"})
assert st==200,(st,result)
need_id=result["needId"]
assert call("listings/"+items[1]+"/requests","same-recipient",{"name":"Recipient","message":"An alternative for the same need.","needId":need_id})[0]==200
reqids=[]
for donor,itemid in zip(donors,items):
    rows=call("mine",donor)[1]["incoming"]
    reqids.append(next(r["id"] for r in rows if r["listingId"]==itemid))
def donor_accept(i):return call("listings/"+items[i],donors[i],{"status":"reserved","requestId":reqids[i]},"PATCH")[0]
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:results=list(pool.map(donor_accept,[0,1]))
assert sorted(results)==[200,409],("Two donors covered the same need",results)
winner=results.index(200);loser=1-winner
assert call("listings/"+items[loser],donors[loser],{"status":"reserved","requestId":reqids[loser]},"PATCH")[0]==409
assert call("needs/"+need_id,"stranger",{"action":"fulfilled"},"PATCH")[0]==403
assert call("needs/"+need_id,"same-recipient",{"action":"fulfilled"},"PATCH")[0]==200
assert all(any(x["id"]==iid for x in call("listings")[1]["listings"]) for iid in items),"A reservation was not released when fulfilled elsewhere"
assert call("listings/"+items[loser],donors[loser],{"status":"reserved","requestId":reqids[loser]},"PATCH")[0]==409,"Late donor approved a fulfilled need"
assert call("needs/"+need_id,"same-recipient",{"action":"reopen"},"PATCH")[0]==200
assert call("listings/"+items[0],donors[0],{"status":"reserved","requestId":reqids[0]},"PATCH")[0]==409,"Old request resurrected on reopen"
assert call("listings/"+items[0]+"/requests","same-recipient",{"name":"Recipient","message":"Fresh request after reopening.","needId":need_id})[0]==200
row=next(r for r in call("mine",donors[0])[1]["incoming"] if r["listingId"]==items[0])
assert row["canApprove"] and row["state"]=="pending"
assert call("requests/"+row["id"],"same-recipient",{"action":"withdraw"},"PATCH")[0]==200
assert call("listings/"+items[0],donors[0],{"status":"reserved","requestId":row["id"]},"PATCH")[0]==409,"Withdrawn request was approved"
# Force expiry only in the isolated local SQLite test database.
assert call("listings/"+items[0]+"/requests","same-recipient",{"name":"Recipient","message":"Request to test expiration.","needId":need_id})[0]==200
import sqlite3
dbfiles=list(Path(".wrangler/state/v3/d1").rglob("*.sqlite"))
assert dbfiles,"Local D1 database not found"
updated=False
for dbfile in dbfiles:
    conn=sqlite3.connect(dbfile,timeout=10)
    try:
        if conn.execute("SELECT name FROM sqlite_master WHERE type='table' AND name='requests'").fetchone():
            cursor=conn.execute("UPDATE requests SET expires_at=0 WHERE id=?",(row["id"],))
            conn.commit();updated=cursor.rowcount>0
    finally:conn.close()
    if updated:break
assert updated
assert call("listings/"+items[0],donors[0],{"status":"reserved","requestId":row["id"]},"PATCH")[0]==409,"Expired request was approved"
view=next(r for r in call("mine",donors[0])[1]["incoming"] if r["id"]==row["id"])
assert view["state"]=="expired" and not view["canApprove"]
# Finish local test listings so they do not clutter browser verification.
for donor,itemid in zip(donors,items):call("listings/"+itemid,donor,{"status":"given"},"PATCH")
print("PASS: same-need donor race, late approval block, fulfillment elsewhere, reopening, withdrawal, and 48-hour expiry")

