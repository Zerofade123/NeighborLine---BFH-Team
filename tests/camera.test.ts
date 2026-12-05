import {test} from 'node:test';
import assert from 'node:assert/strict';
import {cameraMessage,captureCameraPhoto,openCamera,stopCamera} from '../lib/client/camera.ts';

test('camera access requests video only and supports the chosen facing direction',async()=>{
 let request:MediaStreamConstraints|undefined,stopped=0;
 const stream={getTracks:()=>[{stop:()=>stopped++}]} as unknown as MediaStream;
 const devices={getUserMedia:async(input:MediaStreamConstraints)=>{request=input;return stream;}};
 assert.equal(await openCamera(devices,'environment',()=>true),stream);
 assert.equal(request!.audio,false);
 assert.deepEqual((request!.video as MediaTrackConstraints).facingMode,{ideal:'environment'});
 stopCamera(stream);assert.equal(stopped,1);
});

test('closing while permission is pending stops a late stream',async()=>{
 let active=true,stopped=0,resolve!:(value:MediaStream)=>void;
 const stream={getTracks:()=>[{stop:()=>stopped++}]} as unknown as MediaStream;
 const opened=openCamera({getUserMedia:()=>new Promise(done=>{resolve=done;})},'user',()=>active);
 active=false;resolve(stream);
 assert.equal(await opened,null);assert.equal(stopped,1);
});

test('capture refuses an empty video frame and produces a scaled JPEG from a ready frame',async()=>{
 await assert.rejects(captureCameraPhoto({readyState:0,videoWidth:0,videoHeight:0} as HTMLVideoElement),/preview/);
 const original=Object.getOwnPropertyDescriptor(globalThis,'document');
 let drawn=false;
 const canvas={width:0,height:0,getContext:()=>({drawImage:()=>{drawn=true;}}),toBlob:(done:(blob:Blob)=>void,type:string)=>done(new Blob(['jpeg-test'],{type}))};
 Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>canvas}});
 try{
  const photo=await captureCameraPhoto({readyState:2,videoWidth:2800,videoHeight:2100} as HTMLVideoElement);
  assert.equal(photo.type,'image/jpeg');assert.equal(drawn,true);assert.equal(canvas.width,1400);assert.equal(canvas.height,1050);
 }finally{if(original)Object.defineProperty(globalThis,'document',original);else Reflect.deleteProperty(globalThis,'document');}
});

test('camera failures explain permission, missing hardware and a camera in use',()=>{
 for(const [name,word] of [['NotAllowedError','blocked'],['NotFoundError','No camera'],['NotReadableError','busy']]){
  const error=new Error();error.name=name;assert.match(cameraMessage(error),new RegExp(word));
 }
});
