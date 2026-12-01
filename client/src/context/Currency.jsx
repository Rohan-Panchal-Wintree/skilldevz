import { createContext, useContext, useEffect, useState } from 'react';

const storageKey = 'skilldevz-currency';
const CurrencyContext = createContext('EUR');
const storeCurrencies = ['EUR', 'AED', 'USD'];
const selected = value => storeCurrencies.includes(value) ? value : 'EUR';

export function CurrencyProvider({ children }) {
  const [currency, setCurrency] = useState(() => {
    try { return selected(localStorage.getItem(storageKey)); } catch { return 'EUR'; }
  });
  useEffect(() => {
    function sync(event) {
      if (event.key === storageKey || event.key === null) setCurrency(selected(event.newValue));
    }
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  function changeCurrency(value) {
    setCurrency(selected(value));
    try { localStorage.setItem(storageKey, selected(value)); } catch { /* Keep the preference in this tab. */ }
  }
  return <CurrencyContext.Provider value={{ currency, changeCurrency }}>{children}</CurrencyContext.Provider>;
}

export const useCurrency = () => useContext(CurrencyContext);

export function CurrencySelect() {
  const { currency, changeCurrency } = useCurrency();
  return <select className="currency-select" aria-label="Currency" value={currency} onChange={event => changeCurrency(event.target.value)}>
    {storeCurrencies.map(value => <option key={value}>{value}</option>)}
  </select>;
}
