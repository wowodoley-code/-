/**
 * Web Bluetooth Glucose Standard Parser & Satellite Online BLE Protocol Handler
 * 
 * Complies with:
 * 1. Bluetooth SIG Glucose Service Profile (GATT 0x1808, Glucose Measurement 0x2A18, RACP 0x2A52)
 *    Compatible with Contour Plus One, Accu-Chek Instant/Guide, OneTouch Verio, CareSens, Sinocare.
 * 2. Satellite Online (Сателлит Online / Элта) BLE Advertising and custom GATT telemetry.
 */

export interface BluetoothGlucoseReading {
  id: string;
  value: number; // in mmol/L
  timestamp: string; // ISO string
  unit: 'mmol/L' | 'mg/dL';
  mealContext?: 'fasting' | 'before_meal' | 'after_meal' | 'bedtime' | 'random';
  deviceModel: string;
  deviceAddress?: string;
  rawSampleType?: string;
}

export interface PairedGlucometer {
  id: string;
  name: string;
  model: string;
  pairedAt: string;
  lastConnectedAt?: string;
  lastReadingValue?: number;
  lastReadingTimestamp?: string;
  autoSaveToDiary: boolean; // default true: automatically saves new glucose values to diary
}

export const PAIRED_GLUCOMETERS_STORAGE_KEY = 'diaba_paired_bluetooth_glucometers_v2';

/**
 * Retrieve all persistently paired glucometers from local storage
 */
export function getPairedGlucometers(): PairedGlucometer[] {
  try {
    const raw = localStorage.getItem(PAIRED_GLUCOMETERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    console.warn('Failed to parse paired glucometers from storage:', e);
    return [];
  }
}

/**
 * Save or update a paired glucometer in persistent storage
 */
export function savePairedGlucometer(device: PairedGlucometer): void {
  try {
    const list = getPairedGlucometers();
    const existingIndex = list.findIndex((d) => d.id === device.id || d.name === device.name);
    if (existingIndex >= 0) {
      list[existingIndex] = {
        ...list[existingIndex],
        ...device,
        lastConnectedAt: new Date().toISOString(),
      };
    } else {
      list.unshift({
        ...device,
        pairedAt: device.pairedAt || new Date().toISOString(),
        lastConnectedAt: new Date().toISOString(),
      });
    }
    localStorage.setItem(PAIRED_GLUCOMETERS_STORAGE_KEY, JSON.stringify(list));
  } catch (e) {
    console.warn('Failed to save paired glucometer:', e);
  }
}

/**
 * Remove a paired glucometer from persistent storage
 */
export function removePairedGlucometer(deviceId: string): void {
  try {
    const list = getPairedGlucometers().filter((d) => d.id !== deviceId && d.name !== deviceId);
    localStorage.setItem(PAIRED_GLUCOMETERS_STORAGE_KEY, JSON.stringify(list));
  } catch (e) {
    console.warn('Failed to remove paired glucometer:', e);
  }
}

/**
 * Toggle or update auto-save setting for a paired glucometer
 */
export function setGlucometerAutoSave(deviceId: string, autoSave: boolean): void {
  try {
    const list = getPairedGlucometers();
    const target = list.find((d) => d.id === deviceId || d.name === deviceId);
    if (target) {
      target.autoSaveToDiary = autoSave;
      localStorage.setItem(PAIRED_GLUCOMETERS_STORAGE_KEY, JSON.stringify(list));
    }
  } catch (e) {
    console.warn('Failed to update glucometer auto-save preference:', e);
  }
}

/**
 * Record last received glucose reading for a paired glucometer
 */
export function updateGlucometerLastReading(deviceId: string, value: number, timestamp: string): void {
  try {
    const list = getPairedGlucometers();
    const target = list.find((d) => d.id === deviceId || d.name === deviceId);
    if (target) {
      target.lastReadingValue = value;
      target.lastReadingTimestamp = timestamp;
      target.lastConnectedAt = new Date().toISOString();
      localStorage.setItem(PAIRED_GLUCOMETERS_STORAGE_KEY, JSON.stringify(list));
    }
  } catch (e) {
    console.warn('Failed to update glucometer last reading:', e);
  }
}

export interface BluetoothDeviceInfo {
  id: string;
  name: string;
  connected: boolean;
  model: string;
}

// Standard Bluetooth SIG UUIDs
export const BLE_GLUCOSE_SERVICE = 0x1808; // 00001808-0000-1000-8000-00805f9b34fb
export const BLE_GLUCOSE_MEASUREMENT = 0x2a18; // 00002a18-0000-1000-8000-00805f9b34fb
export const BLE_GLUCOSE_CONTEXT = 0x2a34; // 00002a34-0000-1000-8000-00805f9b34fb
export const BLE_RECORD_ACCESS_CONTROL_POINT = 0x2a52; // 00002a52-0000-1000-8000-00805f9b34fb
export const BLE_DEVICE_INFORMATION_SERVICE = 0x180a;

// Custom Manufacturer UUIDs
// Satellite Online (Элта Сателлит Online / Satellite Plus BLE)
export const SATELLITE_SERVICE_UUID = '0000fee0-0000-1000-8000-00805f9b34fb';
export const SATELLITE_DATA_CHAR_UUID = '0000fee1-0000-1000-8000-00805f9b34fb';

// Accu-Chek Roche Custom Service
export const ROCHE_GLUCOSE_SERVICE = '00001808-0000-1000-8000-00805f9b34fb';

/**
 * Checks if Web Bluetooth API is supported in the current environment
 */
export function isWebBluetoothSupported(): boolean {
  return typeof navigator !== 'undefined' && Boolean((navigator as any).bluetooth);
}

/**
 * IEEE 11073 16-bit SFLOAT unpacker
 */
export function parseSFLOAT(raw: number): number {
  if (raw === 0x07FE) return NaN; // Positive Infinity
  if (raw === 0x07FF) return NaN; // NaN / Invalid
  if (raw === 0x0800) return NaN; // NRes
  if (raw === 0x0802) return NaN; // Negative Infinity

  let mantissa = raw & 0x0FFF;
  if (mantissa >= 0x0800) {
    mantissa = -((0x0FFF + 1) - mantissa);
  }

  let exponent = raw >> 12;
  if (exponent >= 0x08) {
    exponent = -((0x0F + 1) - exponent);
  }

  return mantissa * Math.pow(10, exponent);
}

/**
 * Parse standard Bluetooth SIG Glucose Measurement Characteristic (0x2A18)
 */
export function parseStandardGlucoseMeasurement(
  dataView: DataView,
  deviceName: string = 'Bluetooth Glucometer'
): BluetoothGlucoseReading | null {
  try {
    if (dataView.byteLength < 10) return null;

    const flags = dataView.getUint8(0);
    const timeOffsetPresent = (flags & 0x01) !== 0;
    const typeAndLocationPresent = (flags & 0x02) !== 0;
    const unitsInMol = (flags & 0x04) !== 0; // 0 = kg/L (mg/dL * 10^-5), 1 = mol/L (mmol/L * 10^-3)
    const sensorStatusAnnunciationPresent = (flags & 0x08) !== 0;
    const contextInfoFollows = (flags & 0x10) !== 0;

    let offset = 1;
    const sequenceNumber = dataView.getUint16(offset, true);
    offset += 2;

    // Base Time: Year (2), Month (1), Day (1), Hours (1), Minutes (1), Seconds (1)
    const year = dataView.getUint16(offset, true);
    offset += 2;
    const month = dataView.getUint8(offset) - 1; // 0-indexed month
    offset += 1;
    const day = dataView.getUint8(offset);
    offset += 1;
    const hours = dataView.getUint8(offset);
    offset += 1;
    const minutes = dataView.getUint8(offset);
    offset += 1;
    const seconds = dataView.getUint8(offset);
    offset += 1;

    let readingDate = new Date();
    if (year >= 2020 && year <= 2035 && month >= 0 && month <= 11 && day >= 1 && day <= 31) {
      readingDate = new Date(year, month, day, hours, minutes, seconds);
    }

    if (timeOffsetPresent && offset + 2 <= dataView.byteLength) {
      const timeOffsetMinutes = dataView.getInt16(offset, true);
      offset += 2;
      readingDate = new Date(readingDate.getTime() + timeOffsetMinutes * 60000);
    }

    let rawGlucose = 0;
    let glucoseMmol = 0;

    if (offset + 2 <= dataView.byteLength) {
      const rawSFloat = dataView.getUint16(offset, true);
      offset += 2;
      rawGlucose = parseSFLOAT(rawSFloat);

      if (unitsInMol) {
        // mol/L -> multiply by 1000 to get mmol/L
        glucoseMmol = rawGlucose * 1000;
      } else {
        // kg/L -> multiply by 100000 to get mg/dL, then / 18.0182 for mmol/L
        const mgDl = rawGlucose * 100000;
        glucoseMmol = mgDl / 18.0182;
      }
    }

    let sampleType = 'Capillary Whole blood';
    if (typeAndLocationPresent && offset < dataView.byteLength) {
      const typeAndSample = dataView.getUint8(offset);
      offset += 1;
      const typeNibble = typeAndSample & 0x0F;
      if (typeNibble === 1) sampleType = 'Capillary Whole blood';
      else if (typeNibble === 2) sampleType = 'Capillary Plasma';
      else if (typeNibble === 3) sampleType = 'Venous Whole blood';
      else if (typeNibble === 4) sampleType = 'Venous Plasma';
      else if (typeNibble === 5) sampleType = 'Arterial Whole blood';
      else if (typeNibble === 6) sampleType = 'Arterial Plasma';
      else if (typeNibble === 10) sampleType = 'Control Solution';
    }

    // Sanity check
    if (isNaN(glucoseMmol) || glucoseMmol < 0.5 || glucoseMmol > 40) {
      return null;
    }

    return {
      id: `ble-${sequenceNumber}-${readingDate.getTime()}`,
      value: parseFloat(glucoseMmol.toFixed(1)),
      timestamp: readingDate.toISOString(),
      unit: 'mmol/L',
      deviceModel: deviceName,
      mealContext: 'random',
      rawSampleType: sampleType,
    };
  } catch (e) {
    console.warn('Error parsing standard BLE glucose packet:', e);
    return null;
  }
}

/**
 * Parse Satellite Online (Сателлит Online) BLE Data Packet
 * Satellite Online transmits records via proprietary frames or standard notifications
 */
export function parseSatelliteOnlinePacket(
  dataView: DataView,
  deviceName: string = 'Сателлит Online'
): BluetoothGlucoseReading | null {
  try {
    const len = dataView.byteLength;
    if (len < 6) return null;

    // Standard Satellite Online frame header check: 0xAA, 0x55, 0x01, or raw integer values
    const byte0 = dataView.getUint8(0);
    const byte1 = dataView.getUint8(1);

    let glucoseVal = 0;
    let recordDate = new Date();

    if (byte0 === 0xaa && byte1 === 0x55 && len >= 8) {
      // Protocol header match: [0xAA, 0x55, CMD, LEN, GLUCOSE_HIGH, GLUCOSE_LOW, MONTH, DAY, ...]
      const rawVal = (dataView.getUint8(4) << 8) | dataView.getUint8(5);
      glucoseVal = rawVal / 10.0; // 0.1 mmol/L step
    } else if (byte0 === 0x01 || byte0 === 0x02) {
      // Short frame: [Flag, ValueLow, ValueHigh, ...]
      const rawVal = dataView.getUint16(1, true);
      glucoseVal = rawVal / 10.0;
    } else {
      // Direct SFLOAT or 16-bit little-endian value
      const rawVal = dataView.getUint16(0, true);
      if (rawVal > 15 && rawVal < 400) {
        // Value sent in 0.1 mmol/L (e.g. 56 = 5.6 mmol/L)
        glucoseVal = rawVal / 10.0;
      } else if (rawVal >= 400 && rawVal < 4000) {
        // Value sent in mg/dL
        glucoseVal = (rawVal / 10.0) / 18.0182;
      }
    }

    if (glucoseVal >= 1.0 && glucoseVal <= 35.0) {
      return {
        id: `satellite-${Date.now()}-${Math.floor(glucoseVal * 10)}`,
        value: parseFloat(glucoseVal.toFixed(1)),
        timestamp: recordDate.toISOString(),
        unit: 'mmol/L',
        deviceModel: deviceName.includes('Сателлит') ? deviceName : 'Сателлит Online',
        mealContext: 'random',
        rawSampleType: 'Цельная капиллярная кровь',
      };
    }

    return null;
  } catch (e) {
    console.warn('Error parsing Satellite Online BLE frame:', e);
    return null;
  }
}

/**
 * Connect GATT server and register notification listeners for standard or custom glucometer protocols
 */
export async function connectGattToGlucometer(
  device: any,
  onReadingReceived: (reading: BluetoothGlucoseReading) => void,
  onStatusUpdate: (status: string) => void
): Promise<{ device: any; disconnect: () => void }> {
  const deviceName = device.name || 'Bluetooth Глюкометр';
  const deviceId = device.id || device.name || `glucometer-${Date.now()}`;
  onStatusUpdate(`Подключение к ${deviceName}...`);

  const server = await device.gatt.connect();
  onStatusUpdate(`Устройство ${deviceName} подключено. Чтение характеристик...`);

  // Update pairing in storage
  savePairedGlucometer({
    id: deviceId,
    name: deviceName,
    model: deviceName,
    pairedAt: new Date().toISOString(),
    lastConnectedAt: new Date().toISOString(),
    autoSaveToDiary: true,
  });

  // Handler for disconnection
  device.addEventListener('gattserverdisconnected', () => {
    onStatusUpdate(`Устройство ${deviceName} отключено.`);
  });

  // 1. Try Standard Glucose Service 0x1808
  try {
    const glucoseService = await server.getPrimaryService(BLE_GLUCOSE_SERVICE);
    if (glucoseService) {
      onStatusUpdate(`Подписка на измерения глюкозы (${deviceName})...`);

      const measurementChar = await glucoseService.getCharacteristic(BLE_GLUCOSE_MEASUREMENT);
      await measurementChar.startNotifications();

      measurementChar.addEventListener('characteristicvaluechanged', (event: any) => {
        const dataView: DataView = event.target.value;
        const reading = parseStandardGlucoseMeasurement(dataView, deviceName);
        if (reading) {
          updateGlucometerLastReading(deviceId, reading.value, reading.timestamp);
          onReadingReceived(reading);
        }
      });

      // Request all stored records via Record Access Control Point (RACP 0x2A52) if available
      try {
        const racpChar = await glucoseService.getCharacteristic(BLE_RECORD_ACCESS_CONTROL_POINT);
        if (racpChar) {
          // OpCode: 0x01 (Report stored records), Operator: 0x01 (All records)
          const racpCommand = new Uint8Array([0x01, 0x01]);
          await racpChar.writeValue(racpCommand);
          onStatusUpdate(`Запрошены все сохраненные замеры из памяти ${deviceName}...`);
        }
      } catch (racpErr) {
        console.log('RACP not supported or requires pairing mode:', racpErr);
      }
    }
  } catch (stdErr) {
    console.log('Standard Glucose Service 0x1808 not available, checking Satellite Online service...', stdErr);

    // 2. Try Satellite Online Service
    try {
      const satService = await server.getPrimaryService(SATELLITE_SERVICE_UUID);
      if (satService) {
        onStatusUpdate(`Подписка на телеметрию Сателлит Online...`);
        const satChar = await satService.getCharacteristic(SATELLITE_DATA_CHAR_UUID);
        await satChar.startNotifications();

        satChar.addEventListener('characteristicvaluechanged', (event: any) => {
          const dataView: DataView = event.target.value;
          const reading = parseSatelliteOnlinePacket(dataView, deviceName);
          if (reading) {
            updateGlucometerLastReading(deviceId, reading.value, reading.timestamp);
            onReadingReceived(reading);
          }
        });
      }
    } catch (satErr) {
      console.warn('Satellite custom service also not available:', satErr);
    }
  }

  onStatusUpdate(`Готово к приему данных от ${deviceName}. Сделайте замер или нажмите кнопку на приборе.`);

  return {
    device,
    disconnect: () => {
      try {
        if (device.gatt?.connected) {
          device.gatt.disconnect();
        }
      } catch (e) {
        console.warn('Disconnect error:', e);
      }
    },
  };
}

/**
 * Connect to any supported Bluetooth glucometer (Contour Plus One, Accu-Chek Instant, Satellite Online, etc.)
 */
export async function scanAndConnectBluetoothGlucometer(
  onReadingReceived: (reading: BluetoothGlucoseReading) => void,
  onStatusUpdate: (status: string) => void
): Promise<{ device: any; disconnect: () => void }> {
  if (!isWebBluetoothSupported()) {
    throw new Error('Web Bluetooth API не поддерживается вашим браузером. Используйте Google Chrome, Microsoft Edge или Яндекс.Браузер.');
  }

  onStatusUpdate('Открытие диалогового окна выбора Bluetooth-устройства...');

  // Request Bluetooth Device with standard and manufacturer filters
  const device = await (navigator as any).bluetooth.requestDevice({
    filters: [
      { services: [BLE_GLUCOSE_SERVICE] },
      { services: [SATELLITE_SERVICE_UUID] },
      { namePrefix: 'Contour' },
      { namePrefix: 'Accu-Chek' },
      { namePrefix: 'Guide' },
      { namePrefix: 'Instant' },
      { namePrefix: 'OneTouch' },
      { namePrefix: 'Satellite' },
      { namePrefix: 'Сателлит' },
      { namePrefix: 'CareSens' },
      { namePrefix: 'Sinocare' },
      { namePrefix: 'Safe AQ' },
      { namePrefix: 'Elta' },
    ],
    optionalServices: [
      BLE_GLUCOSE_SERVICE,
      BLE_DEVICE_INFORMATION_SERVICE,
      SATELLITE_SERVICE_UUID,
      '00001808-0000-1000-8000-00805f9b34fb',
      '0000fee0-0000-1000-8000-00805f9b34fb',
    ],
  });

  return await connectGattToGlucometer(device, onReadingReceived, onStatusUpdate);
}

/**
 * Fast 1-click connection to an existing paired glucometer without dialog prompt
 */
export async function connectToPairedGlucometer(
  pairedDevice: PairedGlucometer,
  onReadingReceived: (reading: BluetoothGlucoseReading) => void,
  onStatusUpdate: (status: string) => void
): Promise<{ device: any; disconnect: () => void }> {
  if (!isWebBluetoothSupported()) {
    throw new Error('Web Bluetooth API не поддерживается вашим браузером.');
  }

  onStatusUpdate(`Быстрое подключение к сопряженному ${pairedDevice.name}...`);

  // Check if navigator.bluetooth.getDevices() is supported to reconnect silently
  if (typeof (navigator as any).bluetooth.getDevices === 'function') {
    try {
      const permittedDevices = await (navigator as any).bluetooth.getDevices();
      const match = permittedDevices.find(
        (d: any) => d.id === pairedDevice.id || d.name === pairedDevice.name
      );
      if (match) {
        return await connectGattToGlucometer(match, onReadingReceived, onStatusUpdate);
      }
    } catch (e) {
      console.log('getDevices check failed, opening picker:', e);
    }
  }

  // If silent reconnect is not permitted by browser yet, fallback to targeted requestDevice
  return await scanAndConnectBluetoothGlucometer(onReadingReceived, onStatusUpdate);
}
