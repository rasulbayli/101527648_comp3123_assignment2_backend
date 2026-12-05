require('dotenv').config();
const assert = require('node:assert/strict');
const mongoose = require('mongoose');
const User = require('../src/models/User');

const base = process.env.API_BASE_URL || 'http://localhost:5000';
const password = 'TestOnly123!';
const runId = `${Date.now()}${Math.floor(Math.random() * 1000)}`;
const createdUsers = [];
const createdEmployees = [];
let tokenA, tokenB;
let passed = 0;

async function request(route, { method = 'GET', token, json, form, headers = {} } = {}) {
  const requestHeaders = { ...headers };
  if (token) requestHeaders.Authorization = `Bearer ${token}`;
  let body;
  if (json !== undefined) { requestHeaders['Content-Type'] = 'application/json'; body = JSON.stringify(json); }
  if (form !== undefined) body = form;
  const response = await fetch(`${base}${route}`, { method, headers: requestHeaders, body, signal: AbortSignal.timeout(15000) });
  const text = await response.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  return { response, data };
}

function check(label, condition) {
  assert.ok(condition, label);
  passed += 1;
  console.log(`PASS ${label}`);
}

function employeeForm(first, last, email, department, position = 'Developer') {
  const body = new FormData();
  for (const [key, value] of Object.entries({ first_name: first, last_name: last, email, position, salary: '80000', date_of_joining: '2026-01-15', department })) body.append(key, value);
  return body;
}

async function run() {
  const health = await request('/health');
  check('health endpoint reports a connected database', health.response.status === 200 && health.data.database === 'connected');

  const userA = { username: `qaA_${runId}`, email: `qa.a.${runId}@example.test`, password };
  const userB = { username: `qaB_${runId}`, email: `qa.b.${runId}@example.test`, password };
  const signupA = await request('/api/v1/user/signup', { method: 'POST', json: userA });
  check('User A signup returns 201', signupA.response.status === 201);
  if (signupA.data?.user?.id) createdUsers.push(signupA.data.user.id);
  const duplicate = await request('/api/v1/user/signup', { method: 'POST', json: userA });
  check('duplicate signup returns 409', duplicate.response.status === 409);
  const invalidSignup = await request('/api/v1/user/signup', { method: 'POST', json: { username: 'x', email: 'invalid', password: 'short' } });
  check('invalid signup returns 400 with field details', invalidSignup.response.status === 400 && Array.isArray(invalidSignup.data.details));

  const loginA = await request('/api/v1/user/login', { method: 'POST', json: { username: userA.username, password } });
  tokenA = loginA.data?.token;
  check('User A username login returns a JWT', loginA.response.status === 200 && typeof tokenA === 'string');
  const invalidLogin = await request('/api/v1/user/login', { method: 'POST', json: { username: userA.username, password: 'wrong-password' } });
  check('invalid login returns 401', invalidLogin.response.status === 401);
  const noToken = await request('/api/v1/emp/employees');
  check('protected employee API returns 401 without token', noToken.response.status === 401);

  const formA = employeeForm('Avery', 'Example', `avery.${runId}@example.test`, 'Engineering');
  const pictureBytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aHZsAAAAASUVORK5CYII=', 'base64');
  formA.append('profile_picture', new Blob([pictureBytes], { type: 'image/png' }), 'profile-test.png');
  const createA = await request('/api/v1/emp/employees', { method: 'POST', token: tokenA, form: formA });
  const employeeA = createA.data?.employee;
  if (employeeA?._id) createdEmployees.push({ id: employeeA._id, token: tokenA });
  check('employee create accepts multipart picture and returns URL', createA.response.status === 201 && employeeA?.profile_picture?.startsWith('/uploads/'));
  const image = await request(employeeA.profile_picture);
  check('uploaded picture is served by the backend', image.response.status === 200 && image.response.headers.get('content-type')?.startsWith('image/png'));

  const listA = await request('/api/v1/emp/employees', { token: tokenA });
  check('User A list contains only A employee', listA.response.status === 200 && listA.data.employees.length === 1 && listA.data.employees[0]._id === employeeA._id);
  const searchA = await request('/api/v1/emp/employees/search?department=engineering&position=develop', { token: tokenA });
  check('search is case-insensitive, partial and owner-scoped', searchA.response.status === 200 && searchA.data.employees.length === 1 && searchA.data.employees[0]._id === employeeA._id);
  const regexSearch = await request('/api/v1/emp/employees/search?department=%5B.%2A%5D', { token: tokenA });
  check('search metacharacters are treated literally', regexSearch.response.status === 200 && regexSearch.data.employees.length === 0);
  const readA = await request(`/api/v1/emp/employees/${employeeA._id}`, { token: tokenA });
  check('User A can read own employee and photo path', readA.response.status === 200 && readA.data.employee.profile_picture === employeeA.profile_picture);

  const signupB = await request('/api/v1/user/signup', { method: 'POST', json: userB });
  check('User B signup returns 201', signupB.response.status === 201);
  if (signupB.data?.user?.id) createdUsers.push(signupB.data.user.id);
  const loginB = await request('/api/v1/user/login', { method: 'POST', json: { email: userB.email, password } });
  tokenB = loginB.data?.token;
  check('User B email login returns a JWT', loginB.response.status === 200 && typeof tokenB === 'string');
  const listBEmpty = await request('/api/v1/emp/employees', { token: tokenB });
  check('User B does not see A employee', listBEmpty.response.status === 200 && listBEmpty.data.employees.length === 0);
  const searchB = await request('/api/v1/emp/employees/search?department=Engineering', { token: tokenB });
  check('User B search does not reveal A employee', searchB.response.status === 200 && searchB.data.employees.length === 0);
  const hiddenRead = await request(`/api/v1/emp/employees/${employeeA._id}`, { token: tokenB });
  check('User B cannot read A employee', hiddenRead.response.status === 404);
  const hiddenUpdate = await request(`/api/v1/emp/employees/${employeeA._id}`, { method: 'PUT', token: tokenB, json: { first_name: 'Changed', last_name: 'Example', email: 'changed@example.test', position: 'Developer', salary: 80000, date_of_joining: '2026-01-15', department: 'Engineering' } });
  check('User B cannot update A employee', hiddenUpdate.response.status === 404);
  const hiddenDelete = await request(`/api/v1/emp/employees?eid=${employeeA._id}`, { method: 'DELETE', token: tokenB });
  check('User B cannot delete A employee', hiddenDelete.response.status === 404);

  const formB = employeeForm('Blake', 'Sample', `blake.${runId}@example.test`, 'Operations', 'Analyst');
  const createB = await request('/api/v1/emp/employees', { method: 'POST', token: tokenB, form: formB });
  const employeeB = createB.data?.employee;
  if (employeeB?._id) createdEmployees.push({ id: employeeB._id, token: tokenB });
  check('User B can create own employee', createB.response.status === 201 && Boolean(employeeB?._id));
  const listB = await request('/api/v1/emp/employees', { token: tokenB });
  check('User B list contains B only', listB.response.status === 200 && listB.data.employees.length === 1 && listB.data.employees[0]._id === employeeB._id);

  const wrongImage = new FormData();
  for (const [key, value] of Object.entries({ first_name: 'Wrong', last_name: 'File', email: `wrong.${runId}@example.test`, position: 'Tester', salary: '50000', date_of_joining: '2026-01-15', department: 'Quality' })) wrongImage.append(key, value);
  wrongImage.append('profile_picture', new Blob(['not an image'], { type: 'text/plain' }), 'invalid.txt');
  const rejectedType = await request('/api/v1/emp/employees', { method: 'POST', token: tokenA, form: wrongImage });
  check('invalid profile picture type returns 400', rejectedType.response.status === 400);
  const largeImage = new FormData();
  for (const [key, value] of Object.entries({ first_name: 'Large', last_name: 'Image', email: `large.${runId}@example.test`, position: 'Tester', salary: '50000', date_of_joining: '2026-01-15', department: 'Quality' })) largeImage.append(key, value);
  const largeBytes = new Uint8Array(2 * 1024 * 1024 + 1);
  largeImage.append('profile_picture', new Blob([largeBytes], { type: 'image/png' }), 'oversize.png');
  const rejectedSize = await request('/api/v1/emp/employees', { method: 'POST', token: tokenA, form: largeImage });
  check('profile picture over 2 MB returns 400', rejectedSize.response.status === 400);

  if (process.env.API_TEST_RATE_LIMIT === '1') {
    const outcomes = [];
    for (let i = 0; i < 12; i += 1) outcomes.push((await request('/api/v1/user/login', { method: 'POST', json: { username: `absent-${runId}`, password: 'wrong-password' } })).response.status);
    check('repeated login attempts produce 429', outcomes.includes(429));
  }
  console.log(`\n${passed} API checks passed.`);
}

run().catch(error => {
  console.error(`API smoke check failed: ${error.message}`);
  process.exitCode = 1;
}).finally(async () => {
  for (const employee of createdEmployees) {
    await request(`/api/v1/emp/employees?eid=${employee.id}`, { method: 'DELETE', token: employee.token }).catch(() => {});
  }
  if (createdUsers.length && process.env.MONGODB_URI) {
    try {
      await mongoose.connect(process.env.MONGODB_URI);
      await User.deleteMany({ _id: { $in: createdUsers } });
      await mongoose.disconnect();
      console.log('Temporary test accounts removed.');
    } catch (error) {
      console.error(`Cleanup note: remove generated qaA_/qaB_ accounts manually: ${error.message}`);
      await mongoose.disconnect().catch(() => {});
    }
  }
});
