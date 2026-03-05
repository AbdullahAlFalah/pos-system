import { forwardRef } from "react";

const CameraPreview = forwardRef(function CameraPreview(_, ref) {
  return (
    <div
      className="relative w-full max-w-md aspect-video bg-black rounded-lg overflow-hidden"
    >
      <video
        ref={ref}
        autoPlay
        playsInline
        muted
        /* object-cover ensures the video fills the box without black bars */
        className="w-full h-full object-cover" 
      />
    </div>
  );
});

export default CameraPreview;
