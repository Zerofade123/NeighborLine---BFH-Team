/** Camera access stays in the browser. Never request microphone audio. */
export type CameraFacing = "environment" | "user";

export function cameraMessage(error: unknown): string {
 const name = error instanceof Error ? error.name : "";
 if (name === "NotAllowedError" || name === "SecurityError") return "Camera access is blocked. Allow the camera in your browser’s site settings, or choose an existing photo.";
 if (name === "NotFoundError" || name === "DevicesNotFoundError") return "No camera was found on this device. You can choose an existing photo instead.";
 if (name === "NotReadableError" || name === "TrackStartError") return "The camera is busy. Close other apps using it, then try again.";
 return "The camera couldn’t open. Try again or choose an existing photo.";
}

export function stopCamera(stream: MediaStream | null): void {
 for (const track of stream?.getTracks() ?? []) track.stop();
}

/** Stop a late permission result if the camera was already closed. */
export async function openCamera(devices: Pick<MediaDevices, "getUserMedia">, facing: CameraFacing, active: () => boolean): Promise<MediaStream | null> {
 const stream = await devices.getUserMedia({audio:false,video:{facingMode:{ideal:facing},width:{ideal:1920},height:{ideal:1080}}});
 if (!active()) { stopCamera(stream); return null; }
 return stream;
}

/** Capture a real video frame, then pass the resulting file to the normal JPEG pipeline. */
export async function captureCameraPhoto(video: HTMLVideoElement): Promise<File> {
 if (video.readyState < 2 || !video.videoWidth || !video.videoHeight) throw new Error("Wait for the camera preview before taking a photo.");
 const canvas = document.createElement("canvas");
 const scale = Math.min(1,1400/Math.max(video.videoWidth,video.videoHeight));
 canvas.width = Math.max(1,Math.round(video.videoWidth*scale));
 canvas.height = Math.max(1,Math.round(video.videoHeight*scale));
 const context = canvas.getContext("2d");
 if (!context) throw new Error("This browser couldn’t capture the photo. Choose an existing photo instead.");
 context.drawImage(video,0,0,canvas.width,canvas.height);
 const blob = await new Promise<Blob>((resolve,reject)=>canvas.toBlob(value=>value?resolve(value):reject(new Error("The photo couldn’t be captured. Please try again.")),"image/jpeg",0.85));
 return new File([blob],"ayllo-item-"+Date.now()+".jpg",{type:"image/jpeg"});
}
