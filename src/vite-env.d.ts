/// <reference types="vite/client" />

interface BluetoothDevice {
  name?: string;
  gatt?: {
    connect(): Promise<unknown>;
  };
}

interface BluetoothRequestDeviceOptions {
  acceptAllDevices?: boolean;
  optionalServices?: Array<number | string>;
}

interface Bluetooth {
  requestDevice(options: BluetoothRequestDeviceOptions): Promise<BluetoothDevice>;
}

interface Navigator {
  bluetooth?: Bluetooth;
}
