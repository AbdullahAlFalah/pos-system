import { forwardRef } from "react";

const CameraPreview = forwardRef(function CameraPreview(_, ref) {
  return (
    <div
      ref={ref}
      className="
        relative w-full max-w-md aspect-video bg-black rounded-lg overflow-hidden
        [&>video]:w-full [&>video]:h-full [&>video]:object-cover
      "
    >
      {/* If Quagga injects its own video, the CSS selector above ([&>video]) 
         will force that injected video to fill the black area. 
      */}
    </div>
  );
});

export default CameraPreview;
