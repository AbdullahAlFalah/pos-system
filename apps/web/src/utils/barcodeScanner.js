// Barcode Scanner Utility
// This utility handles barcode input from USB/Bluetooth barcode scanners
// Scanners typically act as keyboard devices and send characters followed by Enter

class BarcodeScanner {
  constructor() {
    this.buffer = '';
    this.timeout = null;
    this.listeners = new Set();
    this.isEnabled = false;
    this.timeoutDuration = 100; // ms - time to wait for complete barcode
  }

  // Start listening for barcode scans
  enable() {
    if (this.isEnabled) return;
    
    this.isEnabled = true;
    document.addEventListener('keypress', this.handleKeyPress);
    console.log('Barcode scanner enabled');
  }

  // Stop listening for barcode scans
  disable() {
    if (!this.isEnabled) return;
    
    this.isEnabled = false;
    document.removeEventListener('keypress', this.handleKeyPress);
    this.buffer = '';
    clearTimeout(this.timeout);
    console.log('Barcode scanner disabled');
  }

  // Add a listener for scanned barcodes
  addListener(callback) {
    if (typeof callback === 'function') {
      this.listeners.add(callback);
    }
  }

  // Remove a listener
  removeListener(callback) {
    this.listeners.delete(callback);
  }

  // Handle key press events
  handleKeyPress = (e) => {
    // Ignore if user is typing in an input field (unless it's a barcode input field)
    const target = e.target;
    const isInput = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA';
    const isBarcodeInput = target.dataset?.barcodeInput === 'true';
    
    if (isInput && !isBarcodeInput) {
      return;
    }

    // Prevent default for barcode input
    if (isBarcodeInput) {
      e.preventDefault();
    }

    const char = e.key;

    // Enter key signifies end of barcode
    if (char === 'Enter') {
      if (this.buffer.length > 0) {
        this.processBarcode(this.buffer);
        this.buffer = '';
      }
      clearTimeout(this.timeout);
      return;
    }

    // Add character to buffer
    this.buffer += char;

    // Reset timeout
    clearTimeout(this.timeout);
    this.timeout = setTimeout(() => {
      if (this.buffer.length > 0) {
        this.processBarcode(this.buffer);
        this.buffer = '';
      }
    }, this.timeoutDuration);
  };

  // Process the scanned barcode
  processBarcode(barcode) {
    const trimmedBarcode = barcode.trim();
    
    if (trimmedBarcode.length === 0) return;

    console.log('Barcode scanned:', trimmedBarcode);

    // Notify all listeners
    this.listeners.forEach(callback => {
      try {
        callback(trimmedBarcode);
      } catch (error) {
        console.error('Error in barcode listener:', error);
      }
    });
  }

  // Manual barcode entry
  manualEntry(barcode) {
    if (barcode && barcode.trim().length > 0) {
      this.processBarcode(barcode.trim());
    }
  }

  // Get current state
  isActive() {
    return this.isEnabled;
  }
}

// Create singleton instance
const barcodeScanner = new BarcodeScanner();

export default barcodeScanner;
