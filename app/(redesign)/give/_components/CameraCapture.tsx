"use client";

import {useEffect,useRef,useState} from "react";
import {Button} from "@/components/ayllo/Button";
import {Sheet} from "@/components/ayllo/Dialog";
import {Photo} from "@/components/ayllo/Photo";
import {cameraMessage,captureCameraPhoto,openCamera,stopCamera,type CameraFacing} from "@/lib/client/camera";
import styles from "./PhotoPicker.module.css";

export function CameraCapture({onClose,onChoose,onUse}:{onClose:()=>void;onChoose:()=>void;onUse:(file:File)=>Promise<boolean>}) {
 const video=useRef<HTMLVideoElement>(null);
 const stream=useRef<MediaStream|null>(null);
 const capturing=useRef(false);
 const mounted=useRef(true);
 const [facing,setFacing]=useState<CameraFacing>("environment");
 const [session,setSession]=useState(0);
 const [ready,setReady]=useState(false);
 const [problem,setProblem]=useState<string|null>(null);
 const [shot,setShot]=useState<{file:File;url:string}|null>(null);
 const [saving,setSaving]=useState(false);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);

 useEffect(()=>{
  if(shot)return;
  let active=true;
  const player=video.current;
  const devices=navigator.mediaDevices;
  void (async()=>{
   try{
    if(!devices?.getUserMedia)throw new Error("Camera capture isn’t supported in this browser. Open Ayllo in Safari, Chrome or Edge, or choose an existing photo.");
    const opened=await openCamera(devices,facing,()=>active);
    if(!opened)return;
    stream.current=opened;
    if(!player){stopCamera(opened);return;}
    player.srcObject=opened;
    await player.play();
    if(active&&player.readyState>=2)setReady(true);
   }catch(error){if(active){stopCamera(stream.current);stream.current=null;setProblem(!devices?.getUserMedia?String((error as Error).message):cameraMessage(error));}}
  })();
  return ()=>{active=false;stopCamera(stream.current);stream.current=null;if(player)player.srcObject=null;};
 },[facing,session,shot]);

 useEffect(()=>()=>{if(shot)URL.revokeObjectURL(shot.url);},[shot]);
 useEffect(()=>{
  const leave=()=>{stopCamera(stream.current);stream.current=null;onClose();};
  const hidden=()=>{if(document.hidden)leave();};
  document.addEventListener("visibilitychange",hidden);
  window.addEventListener("pagehide",leave);
  return()=>{document.removeEventListener("visibilitychange",hidden);window.removeEventListener("pagehide",leave);};
 },[onClose]);

 async function capture(){
  if(!video.current||!ready||capturing.current)return;
  capturing.current=true;
  try{
   const file=await captureCameraPhoto(video.current);
   if(!mounted.current)return;
   setShot({file,url:URL.createObjectURL(file)});
   stopCamera(stream.current);stream.current=null;setReady(false);
  }catch(error){setProblem(error instanceof Error?error.message:"The photo couldn’t be captured.");}
  finally{capturing.current=false;}
 }
 function restart(){setShot(null);setProblem(null);setReady(false);setSession(value=>value+1);}
 async function savePhoto(){
  if(!shot||saving)return;
  setSaving(true);
  try{if(await onUse(shot.file))onClose();else setProblem("The photo couldn’t be prepared. Retake it or choose an existing photo.");}
  finally{setSaving(false);}
 }
 return <Sheet open onClose={onClose} dismissible={!saving} title={shot?"Check your photo":"Take a photo"} description="Your camera stays on this device. A photo is added to your draft only when you choose Use this photo.">
  <div className={styles.cameraFrame}>
   {shot?<Photo src={shot.url} alt="Your captured item photo" ratio="4/3" priority/>:<video ref={video} autoPlay playsInline muted aria-label="Camera preview" data-facing={facing} onCanPlay={()=>setReady(true)}/>}
  </div>
  {problem?<p className={styles.error} role="alert">{problem}</p>:!shot&&!ready?<p className={styles.dropHint} role="status">Opening your camera… allow access if your browser asks.</p>:null}
  <div className={styles.buttons}>
   {shot?<><Button onClick={restart} disabled={saving}>Retake</Button><Button variant="primary" onClick={()=>void savePhoto()} loading={saving}>Use this photo</Button></>:<><Button onClick={()=>{setReady(false);setProblem(null);setFacing(value=>value==="environment"?"user":"environment");}} disabled={!!problem}>Switch camera</Button><Button variant="primary" iconStart="camera" onClick={()=>void capture()} disabled={!ready||!!problem}>Capture photo</Button>{problem?<Button onClick={restart}>Try camera again</Button>:null}</>}
   <Button variant="quiet" onClick={()=>{stopCamera(stream.current);stream.current=null;onChoose();}} disabled={saving}>Choose an existing photo</Button>
  </div>
 </Sheet>;
}
