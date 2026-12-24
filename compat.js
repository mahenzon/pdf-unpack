// PDF.js still needs this API on iOS/iPadOS before 17.4, including in its worker.
if (typeof Promise.withResolvers !== 'function') {
  Object.defineProperty(Promise, 'withResolvers', {
    configurable: true,
    writable: true,
    value: function withResolvers() {
      let resolve, reject;
      const promise = new this((res, rej) => { resolve = res; reject = rej; });
      return { promise, resolve, reject };
    },
  });
}

// Both PDF.js and the attachment MIME lookup use this on older Chromium.
if (typeof Object.hasOwn !== 'function') {
  Object.defineProperty(Object, 'hasOwn', {
    configurable: true,
    writable: true,
    value: function hasOwn(object, key) {
      return Object.prototype.hasOwnProperty.call(object, key);
    },
  });
}
