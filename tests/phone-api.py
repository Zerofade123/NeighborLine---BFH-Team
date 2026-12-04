
"""Local-only checks: no provider credentials, texts, or calls."""
import json,sys,urllib.request,urllib.error
base=sys.argv[1] if len(sys.argv)>1 else "http://127.0.0.1:8787"
assert base.startswith(("http://127.0.0.1:","http://localhost:"))
def call(path,user=None,payload=None,method=None):
 headers={"Origin":base}
 if user:headers.update({"oai-authenticated-user-id":user,"oai-authenticated-user-email":user+"@sites.test"})
 if payload is not None:headers["Content-Type"]="application/json"
 request=urllib.request.Request(base+"/api/"+path,data=json.dumps(payload).encode() if payload is not None else None,headers=headers,method=method)
 try:
  with urllib.request.urlopen(request,timeout=20) as response:return response.status,json.load(response)
 except urllib.error.HTTPError as error:return error.code,json.load(error)
assert call("voice/profile")[0]==401
status,data=call("voice/profile","phone-test");assert status==200 and data["config"]["enabled"] is False and data["config"]["verificationReady"] is False
assert data["profile"]["paused"] is True and not data["profile"]["verified"]
assert call("voice/profile","phone-test",{"firstName":"Local phone tester","recipientConsent":True,"giverConsent":False,"paused":True},"PATCH")[0]==200
profile=call("voice/profile","phone-test")[1]["profile"]
assert profile["firstName"]=="Local phone tester" and profile["recipientConsent"] and profile["paused"]
assert not any(k in profile for k in ["phone","phone_cipher","pending_cipher","user_id","email"])
other=call("voice/profile","different-user")[1]["profile"];assert other["firstName"]!="Local phone tester"
status,data=call("voice/verification","phone-test",{"firstName":"Local phone tester","phone":"+12125550102","verificationConsent":True})
assert status==503 and "not connected" in data["error"],(status,data)
assert call("voice/verification-check","phone-test",{"code":"123456"})[0]==503
assert call("voice/retry","phone-test",{"jobId":"anything"})[0]==503
assert call("voice/jobs","phone-test")[1]["jobs"]==[]
status,data=call("voice/webhook",payload={"message":{"type":"tool-calls","call":{"id":"fake"}}})
assert status==401
print("PASS: private account-scoped settings, paused defaults, disabled SMS/calls, and authenticated callbacks")
