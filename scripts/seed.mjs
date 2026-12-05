// npm run seed
//
// Fills a LOCAL development server with a small, believable neighborhood: six neighbors, offers
// with photos, open asks, two asks that already have a match, one request waiting for an answer
// and one reserved item with a pickup plan. Everything goes through the HTTP API, exactly like
// the interface does, signed in as the demo neighbors of lib/platform/dev-users.json.
//
// The server must run with development sign-in:   AYLLO_DEV_AUTH=true npm run dev
//
//   npm run seed                          http://localhost:3000
//   npm run seed -- http://localhost:3100 another local port
//   npm run seed -- --force               add the data again even if it is already there
//
// It refuses any address that is not this computer, so it can never write to a deployment.
import { readFile } from 'node:fs/promises';

const args = process.argv.slice(2);
const force = args.includes('--force');
const base = (args.find(arg => /^https?:\/\//.test(arg)) || process.env.AYLLO_BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');
const fromRoot = relative => new URL('../' + relative, import.meta.url);

function fail(message) { console.error('\nSeed stopped: ' + message + '\n'); process.exit(1); }
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) fail('"' + base + '" is not a local address. The seed only writes to a server on this computer.');

const people = Object.fromEntries(JSON.parse(await readFile(fromRoot('lib/platform/dev-users.json'), 'utf8')).map(person => [person.name, person]));
const { Maya, Andre, Gina, Luis, Priya, Sam } = people;

async function call(person, path, data, method) {
  const headers = { Origin: base };
  if (person) Object.assign(headers, { 'x-dev-user-id': person.id, 'x-dev-user-email': person.email, 'x-dev-user-name': encodeURIComponent(person.name) });
  if (data !== undefined) headers['Content-Type'] = 'application/json';
  let response;
  try {
    response = await fetch(base + '/api/' + path, { method: method || (data === undefined ? 'GET' : 'POST'), headers, body: data === undefined ? undefined : JSON.stringify(data), signal: AbortSignal.timeout(60_000) });
  } catch {
    fail('no server answered at ' + base + '. Start it first with:  AYLLO_DEV_AUTH=true npm run dev');
  }
  const body = await response.json().catch(() => ({}));
  return { status: response.status, body };
}
async function must(person, path, data, method) {
  const result = await call(person, path, data, method);
  if (result.status >= 400) fail((method || (data === undefined ? 'GET' : 'POST')) + ' /api/' + path + ' as ' + person.name + ' answered ' + result.status + ': ' + (result.body.error || 'no message'));
  return result.body;
}
const photo = async name => 'data:image/jpeg;base64,' + (await readFile(fromRoot('public/images/' + name + '.jpg'))).toString('base64');
const details = (objectType, size = '', color = '', material = '', condition = '') => ({ objectType, size, color, material, condition });

// --- Is this a development server, and is it still empty? -------------------------------------
const session = await call(Maya, 'session');
if (session.status !== 200) fail(base + ' answered ' + session.status + ' to /api/session. Is this an Ayllo server?');
if (!session.body.user) fail('this server ignores development sign-in. Stop it and start it again with:  AYLLO_DEV_AUTH=true npm run dev');
if (!force) {
  for (const person of Object.values(people)) {
    const mine = await must(person, 'mine');
    if (mine.listings.length || mine.needs.length) fail('the demo neighbors already have listings here (' + person.name + ' does). Run "npm run seed -- --force" to add the data again, or delete the .data folder and restart the server for an empty database.');
  }
}

// --- Neighborhoods ----------------------------------------------------------------------------
for (const person of Object.values(people)) await must(person, 'profile', { area: person.area, radius: person.radius });
console.log('Neighbors: ' + Object.values(people).map(person => person.name + ' (' + person.area + ', ' + (person.radius ? 'up to ' + person.radius + ' mi' : 'own neighborhood') + ')').join(', '));

// --- Asks first, so that the offers published afterwards raise match alerts ------------------
const ask = (person, title, category, description, attributes) => must(person, 'listings', { kind: 'request', title, category, description, attributes, name: person.name, area: person.area, condition: 'Not applicable', pickup: 'I can come to a public place in or near ' + person.area + ', any day after 5 pm.', photos: [] });
await ask(Maya, 'Looking for a small study chair', 'furniture', 'I started evening classes and study at a folding table. A small chair with a back would help a lot. Any color is fine.', details('chair', 'small'));
await ask(Andre, 'Books to practice reading in English', 'books', 'I am taking an English class at the library. Short books, poetry or easy novels would be perfect for practice.', details('book'));
await ask(Sam, 'Picture books for a four-year-old', 'kids', 'My daughter has read hers a hundred times. Any picture books in English or Spanish are welcome.', details('book'));
await ask(Priya, 'A working microwave for a new neighbor', 'kitchen', 'A family just moved into our building with very little. A small working microwave would help them through the first weeks.', details('microwave', 'small'));

// --- Offers, each with a real photograph -------------------------------------------------------
const offer = async (person, image, title, category, condition, description, pickup, attributes) => (await must(person, 'listings', { kind: 'offer', title, category, condition, description, pickup, attributes, name: person.name, area: person.area, photos: [await photo(image)] })).listing;
const chair = await offer(Gina, 'chair', 'Small grey chair with wooden legs', 'furniture', 'Good', 'Small upholstered chair, grey fabric with light wooden legs. Sturdy and comfortable for a desk. From a smoke-free home.', 'Weekday evenings or Saturday morning, in front of my building near 116th Street.', details('chair', 'small', 'grey', 'fabric', 'good'));
const sofa = await offer(Sam, 'sofa', 'Green velvet sofa, two seats', 'furniture', 'Like new', 'Dark green velvet sofa with two seat cushions and wooden feet. We are moving to a smaller place. You will need two people and a van.', 'Ground floor, easy to carry out. Weekends work best.', details('sofa', 'large', 'green', 'velvet', 'like new'));
const books = await offer(Luis, 'books', 'Poetry and paperback books', 'books', 'Good', 'About a dozen paperback books: poetry, short novels and two notebooks that were never used. Easy reads, good for practice.', 'Any afternoon at the public library entrance on 124th Street.', details('book', '', '', 'paper', 'good'));
const shirts = await offer(Luis, 'clothing', 'T-shirts, adult medium, assorted colors', 'clothing', 'Good', 'Fifteen plain cotton T-shirts, adult medium: white, black, red, yellow and brown. Washed and folded.', 'Any afternoon at the public library entrance on 124th Street.', details('', 'medium', '', 'cotton', 'good'));
const garden = await offer(Priya, 'plant', 'Potting soil, a hand trowel and a ceramic pot', 'garden', 'Good', 'Half a bag of potting soil, a green hand trowel, small pruning shears and a glazed ceramic pot. Enough to start a few herbs on a windowsill.', 'Evenings by the waterfront park entrance, or weekend mornings.', details('', 'small', 'green', 'ceramic', 'good'));

// --- One request still waiting for an answer ----------------------------------------------------
await must(Andre, 'listings/' + garden.id + '/requests', { name: Andre.name, needId: 'new', needTitle: 'Things to start a window herb garden', message: 'Hi Priya, my son wants to grow basil on our windowsill. I can come by on Saturday morning if that works for you.' });

// --- One reserved item with a pickup plan -------------------------------------------------------
await must(Maya, 'listings/' + shirts.id + '/requests', { name: Maya.name, needId: 'new', needTitle: 'Plain shirts for a new job', message: 'Hi Luis, I start a new job next week and these would cover the dress code. I can meet at the library any afternoon.' });
const incoming = (await must(Luis, 'mine')).incoming.find(request => request.listingId === shirts.id);
if (!incoming) fail("Maya's request did not reach Luis.");
await must(Luis, 'listings/' + shirts.id, { status: 'reserved', requestId: incoming.id }, 'PATCH');
await must(Luis, 'listings/' + shirts.id, { action: 'handoff', notes: 'Saturday at 2 pm at the public library entrance on 124th Street. I will carry a blue tote bag.' }, 'PATCH');

// --- Check what a visitor will see --------------------------------------------------------------
const board = (await must(Maya, 'listings')).listings;
const mayaMatches = (await must(Maya, 'matches')).matches, andreMatches = (await must(Andre, 'matches')).matches;
const plan = (await must(Maya, 'mine')).requests.find(request => request.listingId === shirts.id);
if (!mayaMatches.some(match => match.item.id === chair.id)) fail("Maya's ask for a chair did not match Gina's chair.");
if (!andreMatches.some(match => match.item.id === books.id)) fail("Andre's ask for books did not match Luis's books.");
if (plan?.state !== 'accepted' || !plan.handoff) fail('the reserved item has no pickup plan.');
if (!board.some(item => item.id === sofa.id) || board.some(item => item.id === shirts.id)) fail('the board does not show what was expected.');

console.log('Board: ' + board.filter(item => item.kind === 'offer').length + ' items to give and ' + board.filter(item => item.kind === 'request').length + ' asks');
for (const match of [...mayaMatches.map(match => ['Maya', match]), ...andreMatches.map(match => ['Andre', match])]) console.log('Match for ' + match[0] + ': "' + match[1].item.title + '" (' + match[1].label + ', ' + match[1].reason.split(' · ')[1] + ')');
console.log('Waiting for an answer: Andre asked Priya for the gardening things');
console.log('Reserved: Luis keeps the T-shirts for Maya. Pickup plan: ' + plan.handoff);
console.log('\nDone. Open ' + base + '/login and choose a neighbor under "Local development sign-in".');
console.log('Maya and Andre have matches, Luis and Priya have requests, Maya has a pickup planned.');
