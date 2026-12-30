import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import {autoAttachSupabasePlugin} from './sdk/supabasePlugin.ts';

createRoot(document.getElementById('root')!).render(<App />);

// Automatically hot-injects the Supabase DatabaseProvider when the server has Supabase configured.
void autoAttachSupabasePlugin();
