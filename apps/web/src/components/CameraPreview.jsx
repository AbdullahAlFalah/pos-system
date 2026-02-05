import { forwardRef } from "react";

const CameraPreview = forwardRef(function CameraPreview(_, ref) {
  return (
    <div className="w-full max-w-md mx-auto mt-2">

      <p className="mb-2 text-sm text-gray-600 dark:text-gray-400">
        Camera Preview:
      </p>

      <video
        ref={ref}
        playsInline
        muted
        autoPlay
        className="w-full max-w-sm rounded-lg border border-gray-300 dark:border-[#333]"
      />

    </div>
  );
});

export default CameraPreview;
