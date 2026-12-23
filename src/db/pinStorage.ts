import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { hashPin, verifyPinHash } from '@/domain';

const PIN_STORAGE_KEY = 'struku.owner_pin_hash.v1';

async function sha256(input: string): Promise<string> {
  return Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, input);
}

function generateSalt(): string {
  const bytes = Crypto.getRandomBytes(16);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

async function readRawPinHash(): Promise<string | null> {
  if (Platform.OS === 'web') {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(PIN_STORAGE_KEY) : null;
  }
  return SecureStore.getItemAsync(PIN_STORAGE_KEY);
}

async function writeRawPinHash(value: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PIN_STORAGE_KEY, value);
    }
    return;
  }
  await SecureStore.setItemAsync(PIN_STORAGE_KEY, value);
}

export async function hasOwnerPin(): Promise<boolean> {
  const stored = await readRawPinHash();
  return stored !== null && stored.length > 0;
}

export async function saveOwnerPin(pin: string): Promise<void> {
  const salt = generateSalt();
  const hashed = await hashPin(pin, salt, sha256);
  await writeRawPinHash(hashed);
}

export async function verifyOwnerPin(pin: string): Promise<boolean> {
  const stored = await readRawPinHash();
  if (!stored) return false;
  return verifyPinHash(pin, stored, sha256);
}
