import { forwardRef } from "react";

const CameraPreview = forwardRef(function CameraPreview(_, ref) {
  return (
    <div
      ref={ref}
      className="relative w-full max-w-md aspect-video bg-black rounded-lg overflow-hidden mt-4"
    >
      <p className="absolute top-2 left-2 z-10 text-white text-sm">
        Camera Preview:
      </p>
    </div>
  );
});

export default CameraPreview;
