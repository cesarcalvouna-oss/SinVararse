import { Redirect } from 'expo-router';
import { useSession } from '../src/lib/auth';

export default function IndexScreen() {
  const session = useSession();
  return <Redirect href={session ? '/(app)/home' : '/(auth)/login'} />;
}
