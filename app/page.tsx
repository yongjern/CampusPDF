import { gate } from '../server/auth';
import Editor from './Editor';
import Login from './Login';
import { sample } from './sample';

export default async function Page() {
  const { user, method } = await gate();
  if (user) return <Editor key={user.uid} {...user} />;
  const artwork = await sample().assets.landscape.arrayBuffer();
  return <Login method={method} landscape={`data:image/svg+xml;base64,${Buffer.from(artwork).toString('base64')}`} />;
}
