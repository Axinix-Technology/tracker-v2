import React, { createContext, useContext, useState } from 'react';

const defaultSettings = {
  phone: '+91 79047 36342',
  email: 'axinixtechnologies@gmail.com',
  address: 'Coimbatore, India',
  wa: 'https://wa.me/917904736342',
  fb: 'https://facebook.com/axinixtechnologies',
  ig: 'https://instagram.com/axinixtechnologies',
  li: 'https://linkedin.com/company/axinix-technologies',
};

const SettingsContext = createContext();

export function SettingsProvider({ children }) {
  const [settings, setSettings] = useState(() => {
    const saved = localStorage.getItem('axinix_settings');
    if (!saved) return defaultSettings;
    const parsed = JSON.parse(saved);
    if (parsed.phone === '+9179047 363420') {
      parsed.phone = defaultSettings.phone;
    }
    return parsed;
  });

  const updateSettings = (newSettings) => {
    setSettings(prev => {
      const updated = { ...prev, ...newSettings };
      localStorage.setItem('axinix_settings', JSON.stringify(updated));
      return updated;
    });
  };

  return (
    <SettingsContext.Provider value={{ settings, updateSettings }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings() {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
}

