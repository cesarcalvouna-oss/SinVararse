import { connection } from 'next/server';
import Image from 'next/image';
import logo from './icon.png';
import { Portal } from './Portal';

export default async function Page() {
  await connection();
  const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url?.startsWith('https://') || !key?.startsWith('sb_publishable_')) {
    return <main>Configura la URL HTTPS y la clave pública publishable de Supabase.</main>;
  }
  return <Portal url={url} publishableKey={key} logo={<Image src={logo} unoptimized alt="" width={44} height={44} />} />;
}
