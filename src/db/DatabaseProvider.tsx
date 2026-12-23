import { SQLiteProvider } from 'expo-sqlite';
import type { PropsWithChildren } from 'react';

import { DATABASE_NAME, initializeDatabase } from './schema';

export function DatabaseProvider({ children }: PropsWithChildren) {
  return (
    <SQLiteProvider databaseName={DATABASE_NAME} onInit={initializeDatabase}>
      {children}
    </SQLiteProvider>
  );
}
