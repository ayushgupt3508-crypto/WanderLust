import path from 'node:path';
import dotenv from 'dotenv';

dotenv.config({ path: path.resolve(__dirname, '../.env') });

const BASE_URL = `http://localhost:${process.env.PORT || 4000}/api/v1`;

function futureDate(daysFromToday: number): string {
  const d = new Date(Date.now() + daysFromToday * 24 * 60 * 60 * 1000);
  return d.toISOString().slice(0, 10);
}

async function main() {
  const loginRes = await fetch(`${BASE_URL}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: 'customer@wanderlust.in',
      password: 'Customer@123',
    }),
  });

  if (!loginRes.ok) {
    throw new Error(`Login failed with status ${loginRes.status}`);
  }

  const setCookies = loginRes.headers.getSetCookie();
  const cookieHeader = setCookies.map((c) => c.split(';')[0]).join('; ');

  const vehiclesRes = await fetch(`${BASE_URL}/vehicles?pageSize=1`);
  const vehiclesJson = (await vehiclesRes.json()) as { data: Array<{ id: string }> };
  const vehicleId = vehiclesJson.data[0]?.id;
  if (!vehicleId) {
    throw new Error('No available vehicle found to race-test.');
  }

  const startDate = futureDate(45);
  const endDate = futureDate(46);

  console.log(`Firing 2 simultaneous bookings for vehicle ${vehicleId} (${startDate}..${endDate})`);

  const payload = JSON.stringify({ vehicleId, startDate, endDate });
  const [resA, resB] = await Promise.all([
    fetch(`${BASE_URL}/bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: payload,
    }),
    fetch(`${BASE_URL}/bookings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: cookieHeader },
      body: payload,
    }),
  ]);

  console.log('Response 1 status:', resA.status);
  console.log('Response 2 status:', resB.status);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

