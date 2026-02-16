// Unified Barcode Scanner Utility
// 1) This utility handles barcode input from USB/Bluetooth barcode scanners:
// Scanners typically act as keyboard devices and send characters followed by Enter
// 2) Camera-based scanning (phone camera / webcam)
// Includes duplicate-scan protection & performance optimizations

// import { BrowserMultiFormatReader } from '@zxing/browser';
import Quagga from '@ericblade/quagga2';

class BarcodeScanner {
  constructor() {
    /* ===============================
     * KEYBOARD SCANNER STATE
     * =============================== */
    this.buffer = '';
    this.timeout = null;
    this.isKeyboardEnabled = false;
    this.timeoutDuration = 150; // ms - time to wait for complete barcode

    /* ===============================
     * CAMERA SCANNER STATE
     * =============================== */
    // this.codeReader = null;
    this._quaggaRunning = false;
    this.videoElement = null;
    this.isCameraActive = false;

    /* ===============================
     * SOUND EFFECT
     * =============================== */
    this.scanSound = new Audio('/sounds/scan.mp3');
    this.scanSound.volume = 0.5;

    // Audio unlock helper — some browsers block audio until user interaction.
    this._audioUnlocked = false;
    this.unlockAudioOnce = () => {
      if (this._audioUnlocked) return;
      this.scanSound.play().then(() => {
        // Pause immediately; this "unlocks" future playback in many browsers.
        this.scanSound.pause();
        this.scanSound.currentTime = 0;
        this._audioUnlocked = true;
        console.log('Barcode scan sound unlocked by user interaction');
      }).catch(() => {
        console.debug('Attempt to unlock barcode scan sound failed (autoplay policy)');
      });
    };

    /* ===============================
     * SHARED STATE
     * =============================== */
    this.scanListeners = new Set();
    this.statusListeners = new Set();

    // Duplicate scan protection (Dedupe within short time window)
    this.lastScannedCode = null;
    this.lastScanTime = 0;
    this.duplicateThreshold = 1500; // ms (ignore same barcode within this window)
  }

  /* ===============================
   * LISTENER MANAGEMENT
   * =============================== */
  // Add the listener for scanned barcodes
  addListener(callback) {
    if (typeof callback !== 'function') return; 
    this.scanListeners.add(callback);
  }

  // Remove the listener
  removeListener(callback) {
    this.scanListeners.delete(callback);
  }

  /* ===============================
   * KEYBOARD SCANNER
   * =============================== */
  // Start listening for barcode scans
  enableKeyboard() {
    if (this.isKeyboardEnabled) return;
    this.isKeyboardEnabled = true;
    document.addEventListener('keydown', this.handleKeyPress);
    // Try to unlock audio on first user click (works around autoplay restrictions)
    document.addEventListener('click', this.unlockAudioOnce, { once: true });
    console.log('Keyboard barcode scanner enabled');
    this.notifyStatus();
  }

  // Stop listening for barcode scans
  disableKeyboard() {
    if (!this.isKeyboardEnabled) return;
    this.isKeyboardEnabled = false;
    document.removeEventListener('keydown', this.handleKeyPress);
    this.buffer = '';
    clearTimeout(this.timeout);
    console.log('Keyboard barcode scanner disabled');
    this.notifyStatus();
  }

  // Handle key press events
  handleKeyPress = (e) => {
    const target = e.target;

    const isBarcodeInput =
      target instanceof HTMLElement &&
      target.dataset?.barcodeInput === 'true';

    const key = e.key;

    // First: Ignore modifier / navigation keys bc that can NEVER be barcode data
    if (
      key === 'Shift' ||
      key === 'Alt' ||
      key === 'Control' ||
      key === 'Meta' ||
      key === 'Tab' ||
      key === 'Escape' ||
      key === 'Space' ||
      key.startsWith('Arrow') ||
      /^F\d+$/.test(key) // F1–F12 ONLY
    ) {
      return;
    }
    if (key === 'Backspace') {
      this.buffer = this.buffer.slice(0, -1); // Remove last char from buffer
      return;
    }

    // Second: Enter key signifies submission of barcode (manual OR scanner)
    if (key === 'Enter') {
      // Only process if buffer has content (prevents accidental submits)
      if (this.buffer.length >= 6) {
        // Prevent form submit only if inside barcode input
        if (isBarcodeInput) {
          // Prevent default for barcode input
          e.preventDefault(); // Stop form submit/newline
        }
        // Process the accumulated barcode (from scanner or manual entry)
        this.processBarcode(this.buffer, 'keyboard');
      }

      this.buffer = '';
      return;
    }

    // Third: Ignore non-character keys (Only accept real characters)
    if (key.length !== 1) return;

    // Fourth: IMPORTANT only collect chars if:
    // - user is typing inbarcode input (manual)
    // - OR scanner (not focused on input)
    if (!isBarcodeInput && document.activeElement !== document.body) {
      return;
    }

    // Fifth: Add normal character to buffer (Accumulate characters)
    this.buffer += key;
  };

  /* ===============================
   * CAMERA SCANNER
   * =============================== */
  async startCamera(previewContainer) {
    if (this.isCameraActive || this._quaggaRunning) return;
    if (!previewContainer) {
      throw new Error('Video element is required to start camera scanner');
    }

    this.videoElement = previewContainer;

    // New Quagga-based implementation
    return new Promise((resolve, reject) => {
      Quagga.init(
        {
          inputStream: {
            type: 'LiveStream',
            target: previewContainer, // Uses my existing custom comp that is a DIV
            constraints: {
              facingMode: 'environment',
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          },
          locate: true,
          decoder: {
            readers: [
              'code_128_reader',
              'ean_reader',
              'ean_8_reader',
              'upc_reader',
              'upc_e_reader',
            ],
          },
        },
        err => {
          if (err) {
            console.error('Quagga init failed:', err);
            this.isCameraActive = false;
            this._quaggaRunning = false;
            this.notifyStatus();
            reject(err);
            return;
          }

          // ✅ Attach listener ONCE
          Quagga.offDetected(this._handleQuaggaDetect);
          Quagga.onDetected(this._handleQuaggaDetect);

          Quagga.start();
          this._quaggaRunning = true;
          this.isCameraActive = true;
          this.notifyStatus();

          console.log('Camera barcode scanner started (Quagga)');
          resolve();
        }
      );

    });
  }

  stopCamera() {
    if (!this._quaggaRunning) return;

    try {
      Quagga.offDetected(this._handleQuaggaDetect);
      Quagga.stop();
    } catch (err) {
      console.warn('Quagga stop warning:', err);
    }

    // Stop media tracks manually (important)
    const stream = this.videoElement?.srcObject;
    if (stream && stream instanceof MediaStream) {
      stream.getTracks().forEach(track => track.stop());
    }

    this._quaggaRunning = false;
    this.isCameraActive = false;
    this.videoElement = null;

    console.log('Camera barcode scanner stopped (Quagga)');
    this.notifyStatus();
  }

  /* ===============================
   * SHARED BARCODE PROCESSING
   * =============================== */
  // Process the scanned barcode
  async processBarcode(rawBarcode, source = 'unknown') {
    const barcode = rawBarcode?.trim();
    if (!barcode) return;

    const now = Date.now();

    // Duplicate scan protection
    if (
      barcode === this.lastScannedCode &&
      now - this.lastScanTime < this.duplicateThreshold
    ) {
      return;
    }

    // 📷 Extra throttle for camera (ZXing frame spam)
    if (source === 'camera' && now - this.lastScanTime < 300) {
      return;
    }

    this.lastScannedCode = barcode;
    this.lastScanTime = now;
    console.log(`Barcode scanned (${source}):`, barcode);

    // 🔊 Immediate sound feedback (may be blocked by autoplay policies)
    this._playSound();

    // Yield to Browser before heavy listeners
    await Promise.resolve();

    // Notify all scanListeners
    this._emitBarcode(barcode, source);
  }

  /* ===============================
   * EMISSION HELPERS
   * =============================== */
  _handleQuaggaDetect = (data) => {
    const code = data?.codeResult?.code;
    if (!code) return;

    // Let YOUR logic decide duplicates / throttling
    this.processBarcode(code, 'camera');
  }

  _emitBarcode(barcode, source) {
    this.scanListeners.forEach(callback => {
      try {
        callback(barcode, source);
      } catch (error) {
        console.error('Error in barcode listener:', error);
      }
    });
  }

  _playSound() {
    this.scanSound.currentTime = 0;
    this.scanSound.play().catch(err => {
      console.debug('Barcode scan sound blocked:', err);
    });
  }

  // Manual barcode entry
  manualEntry(barcode) {
    if (barcode && barcode.trim().length > 0) {
      this.processBarcode(barcode.trim(), 'keyboard');
      this.buffer = ''; // Clear buffer after manual entry as well
    }
  }

  /* ===============================
   * STATUS HELPERS
   * =============================== */
  // Get current state
  isKeyboardActive() {
    return this.isKeyboardEnabled;
  }

  isCameraRunning() {
    return this.isCameraActive;
  }

  /* ===============================
   * STATUS SUBSCRIPTIONS
   * =============================== */
  notifyStatus() {
    const status = {
      keyboard: this.isKeyboardEnabled,
      camera: this.isCameraActive,
    };

    this.statusListeners.forEach(cb => {
      try {
        cb(status);
      } catch (err) {
        console.error('Error in status listener:', err);
      }
    });
  }

  subscribeStatus(callback) {
    if (typeof callback === 'function') {
      this.statusListeners.add(callback);

      // Emit current status immediately
      callback({
        keyboard: this.isKeyboardEnabled,
        camera: this.isCameraActive,
      });

      // Return unsubscribe
      return () => this.statusListeners.delete(callback);
    }
  }

}

// Create singleton instance
const barcodeScanner = new BarcodeScanner();

export default barcodeScanner;
