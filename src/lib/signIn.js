import { api } from './api';
import { DIRECT_API_URL, onOwnAddress } from './config';
import { settleRoad } from './road';
import { newSecret } from './secret';

/**
 * Sign in with an email and password. The answer is the server's: signed in, or which shop to choose.
 *
 * The password always goes straight to the server, so its limits on wrong passwords count this person's own address. Where
 * the browser refuses the server's cookie (Safari, iPhones, private windows: lib/config.js), the server answers with a code instead, good
 * once, for a minute, with this page's secret; brought back through the app's own address, it becomes the cookie.
 */
export async function signInWith(typed) {
  await settleRoad();
  if (!onOwnAddress()) return api.post('/auth/login', typed);
  const { verifier, challenge } = await newSecret();
  const res = await api.post(`${DIRECT_API_URL}/auth/login`, { ...typed, handover: challenge });
  return res?.handover ? api.post('/auth/handover', { code: res.handover, verifier }) : res;
}
