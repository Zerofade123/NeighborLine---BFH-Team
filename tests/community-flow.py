"""Local server only (AYLLO_DEV_AUTH=true, fresh PGlite directory): real HTTP, multiple identities, no external provider calls."""
import base64, json, sys, urllib.request, urllib.error, uuid
from pathlib import Path
base = sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:3000'
assert base.startswith(('http://127.0.0.1:', 'http://localhost:')), 'Local tests only'
suffix=uuid.uuid4().hex[:8]
giver,recipient,stranger=['community-'+role+'-'+suffix for role in ['giver','recipient','stranger']]
def call(path,user=None,data=None,method=None):
    headers={'Origin':base}
    if user: headers.update({'x-dev-user-id':user,'x-dev-user-email':user+'@dev.ayllo.test'})
    payload=json.dumps(data).encode() if data is not None else None
    if payload: headers['Content-Type']='application/json'
    request=urllib.request.Request(base+'/api/'+path,data=payload,headers=headers,method=method)
    try:
        with urllib.request.urlopen(request,timeout=45) as r: return r.status,json.load(r)
    except urllib.error.HTTPError as e: return e.code,json.load(e)
photo_bytes=Path('public/images/chair.jpg').read_bytes()
photo='data:image/jpeg;base64,'+base64.b64encode(photo_bytes).decode()
data={'title':'Small study chair '+suffix,'description':'Small grey chair with wooden legs','name':'Gina','category':'furniture','kind':'offer','condition':'Good','area':'QA match '+suffix,'pickup':'A daytime public-place handoff','photos':[photo]}
assert call('matches')[0]==401
assert call('safety')[0]==401
status,need_post=call('listings',recipient,dict(data,kind='request',title='Looking for a small study chair',name='Maya',photos=[]));assert status==201,(status,need_post)
need_id=next(n['id'] for n in call('mine',recipient)[1]['needs'] if n['title']=='Looking for a small study chair')
status,posted=call('listings',giver,data);assert status==201,(status,posted)
item=posted['listing'];iid=item['id']
matches=call('matches',recipient)[1];assert matches['unread']==1,matches
match=matches['matches'][0];assert match['item']['id']==iid and match['needId']==need_id
assert 'same neighborhood' in match['reason'] and match['label']=='Strong match'
assert call('matches',stranger)[1]['matches']==[]
assert call('matches/'+match['id'],stranger,{'action':'read'},'PATCH')[0]==404
assert call('matches/'+match['id'],recipient,{'action':'read'},'PATCH')[0]==200
assert call('matches',recipient)[1]['unread']==0
assert call('matches',recipient,{'action':'refresh'})[0]==200
assert len(call('matches',recipient)[1]['matches'])==1,'Refresh duplicated an alert'
assert call('listings',giver,dict(data,category='weapons'))[0]==400
assert call('enrichment',recipient,{'title':'chair','description':'grey chair'})[1]['available'] is False
# Four photos near the exact processed-image cap fit below the overall body cap.
large_bytes=photo_bytes+b'\x00'*max(0,974980-len(photo_bytes))
large='data:image/jpeg;base64,'+base64.b64encode(large_bytes).decode()
assert len(large)<=1300000
status,large_post=call('listings',giver,dict(data,title='Four-photo upload boundary',photos=[large]*4));assert status==201,(status,large_post)
assert call('listings',giver,dict(data,photos=[large+'AAAA']))[0]==400
# Different type/area don't create a match for this need.
before=len(call('matches',recipient)[1]['matches'])
assert call('listings',giver,dict(data,title='A green sofa',description='A large green couch'))[0]==201
assert call('listings',giver,dict(data,area='Somewhere else'))[0]==201
assert len(call('matches',recipient)[1]['matches'])==before
status,result=call('listings/'+iid+'/requests',recipient,{'name':'Maya','message':'Saturday at the library works.','needId':need_id});assert status==200,(status,result)
rid=next(r['id'] for r in call('mine',giver)[1]['incoming'] if r['listingId']==iid)
assert call('listings/'+iid,giver,{'status':'reserved','requestId':rid},'PATCH')[0]==200
assert call('matches',recipient)[1]['matches']==[], 'Reserved need retained alerts'
assert call('listings/'+iid,giver,{'action':'handoff','notes':'Saturday 2 pm, agreed library entrance.'},'PATCH')[0]==200
assert call('safety',stranger,{'action':'report','targetType':'request','targetId':rid,'reason':'spam'})[0]==404
assert call('safety',recipient,{'action':'report','targetType':'request','targetId':rid,'reason':'other','details':'Local test report'})[0]==200
assert call('safety',giver,{'action':'block','targetType':'request','targetId':rid})[0]==200
owned=next(x for x in call('mine',giver)[1]['listings'] if x['id']==iid)
assert owned['status']=='available' and owned['handoff']=='',owned
assert call('matches',recipient)[1]['matches']==[],'Blocked giver retained alerts'
assert all(x['id']!=iid for x in call('listings',recipient)[1]['listings'])
assert any(x['id']==iid for x in call('listings')[1]['listings']),'Block should not imply anonymous privacy'
assert call('listings/'+iid+'/requests',recipient,{'name':'Maya','message':'Another request','needId':need_id})[0]==403
assert call('listings/'+iid,giver,{'status':'reserved','requestId':rid},'PATCH')[0]==409
block=call('safety',giver)[1]['blocks'][0]
assert call('safety/'+block['id'],stranger,{},'PATCH')[0]==404
assert call('safety/'+block['id'],giver,{},'PATCH')[0]==200
old=next(r for r in call('mine',giver)[1]['incoming'] if r['id']==rid)
assert old['state']=='withdrawn' and not old['canApprove']
assert call('voice/verification',recipient,{'phoneNumber':'+12125550102','verificationConsent':True})[0]==503
assert call('voice/retry',recipient,{'jobId':'fake'})[0]==503
assert call('needs/'+need_id,recipient,{'action':'fulfilled'},'PATCH')[0]==200
assert call('matches',recipient)[1]['matches']==[]
print('PASS: need-first alerts, private inbox, deduplication, four-photo limits, relevance, reservation invalidation, reporting, enforced blocking, and calls off')
