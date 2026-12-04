'use strict';

// jest-expo's environment plus `__setTimeZone`: the sandbox's `process.env` is a copy, so setting TZ
// there never reaches the engine. This sets it on the worker's real process, which re-reads it.
const Base = require('jest-expo/src/preset/nativeEnvironment.js');

const DEFAULT_TZ = process.env.TZ;

class TimeZoneEnvironment extends Base {
  constructor(...args) {
    super(...args);
    this.global.__setTimeZone = (tz) => {
      process.env.TZ = tz;
    };
  }

  async teardown() {
    process.env.TZ = DEFAULT_TZ;
    await super.teardown();
  }
}

module.exports = TimeZoneEnvironment;
