import { useCallback, useState } from 'react';

export interface RememberedContact {
  name: string;
  phone: string;
  shippingAddress: string;
}

const STORAGE_KEY = 'jastipgo_last_contact';

function readStoredContact(): RememberedContact | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<RememberedContact>;
    if (!parsed.name && !parsed.phone && !parsed.shippingAddress) return null;
    return {
      name: parsed.name || '',
      phone: parsed.phone || '',
      shippingAddress: parsed.shippingAddress || '',
    };
  } catch {
    return null;
  }
}

export function useRememberedContact() {
  const [savedContact, setSavedContact] = useState<RememberedContact | null>(() => readStoredContact());

  const saveContact = useCallback((contact: RememberedContact) => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(contact));
      setSavedContact(contact);
    } catch {
      // Ignore storage quota errors
    }
  }, []);

  return { savedContact, saveContact };
}
