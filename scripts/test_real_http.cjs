const { PrismaClient } = require('@prisma/client');
const crypto = require('crypto');

const prisma = new PrismaClient({
  datasources: { db: { url: 'file:G:/rpihm-campusos/prisma/isolated_test.db' } }
});

function hashSessionToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

async function run() {
  const users = await prisma.userAccount.findMany({ select: { id: true, email: true, role: true } });
  
  async function createSessionForRole(role, options = {}) {
    const user = users.find(u => u.role === role);
    if (!user) throw new Error('User not found for role: ' + role);
    const token = crypto.randomBytes(32).toString('hex');
    const tokenHash = hashSessionToken(token);
    const expiresAt = options.expired
      ? new Date(Date.now() - 3600 * 1000) // expired 1 hour ago
      : new Date(Date.now() + 24 * 3600 * 1000);
    
    await prisma.session.create({
      data: {
        tokenHash,
        userId: user.id,
        expiresAt,
        revokedAt: options.revoked ? new Date() : null,
      }
    });
    return token;
  }

  const adminToken = await createSessionForRole('SYSTEM_ADMIN');
  const hodToken = await createSessionForRole('ACADEMIC_ADMIN');
  const facultyToken = await createSessionForRole('FACULTY_MEMBER');
  const studentToken = await createSessionForRole('STUDENT_VIEWER');

  const expiredToken = await createSessionForRole('STUDENT_VIEWER', { expired: true });
  const revokedToken = await createSessionForRole('FACULTY_MEMBER', { revoked: true });
  const tamperedToken = crypto.randomBytes(32).toString('hex'); // completely synthetic unrecorded token

  const supportedModules = [
    'students',
    'academics',
    'faculty',
    'attendance',
    'timetable',
    'examinations',
    'finance',
    'placements',
    'facilities',
    'calendar',
    'notices',
    'reports',
    'settings',
  ];

  const hodModules = [
    'students',
    'academics',
    'faculty',
    'attendance',
    'timetable',
    'examinations',
    'finance',
    'placements',
    'facilities',
    'calendar',
    'notices',
    'reports',
  ];

  let passedAssertions = 0;
  let failedAssertions = 0;

  async function testReq(desc, path, token, expectedStatus, expectedLocation = null, verifyYeti = null) {
    const headers = {};
    if (token) headers['Cookie'] = 'rpihm_session_token=' + token;
    const res = await fetch('http://localhost:3008' + path, { headers, redirect: 'manual' });
    const text = await res.text();
    const hasForbidden = text.includes('Access Denied') || text.includes('403') || text.includes('This workspace is restricted');
    const hasYeti404 = text.includes('Not Found') || text.includes('404') || text.includes('Yeti') || text.includes('Hello?? Is somebody there?!?');
    const location = res.headers.get('location');

    let ok = res.status === expectedStatus;
    if (expectedLocation && location !== expectedLocation) ok = false;
    if (verifyYeti === '404' && !hasYeti404) ok = false;
    if (verifyYeti === '403' && !hasForbidden) ok = false;

    if (ok) {
      passedAssertions++;
      console.log(`  ✓ PASS: ${desc} -> HTTP ${res.status}${location ? ' -> ' + location : ''}${verifyYeti ? ' (Yeti ' + verifyYeti + ' verified)' : ''}`);
    } else {
      failedAssertions++;
      console.error(`  ✗ FAIL: ${desc} -> Expected HTTP ${expectedStatus}${expectedLocation ? ' loc:' + expectedLocation : ''}, received ${res.status} (loc: ${location})`);
    }

    return { status: res.status, hasForbidden, hasYeti404, location };
  }

  console.log('\n=================================================================');
  console.log('REAL HTTP ENDPOINT VERIFICATION (Next.js Production Build)');
  console.log('Target: http://localhost:3008 (isolated_test.db)');
  console.log('=================================================================');

  console.log('\n[1. Unauthenticated & Invalid Session Redirection to Login]');
  await testReq('Unauth accessing /modules/students', '/modules/students', null, 307, '/login');
  await testReq('Unauth accessing /modules/notices', '/modules/notices', null, 307, '/login');
  await testReq('Unauth accessing /modules/settings', '/modules/settings', null, 307, '/login');
  await testReq('Unauth accessing /portal/student', '/portal/student', null, 307, '/login');
  await testReq('Unauth accessing /portal/faculty', '/portal/faculty', null, 307, '/login');
  await testReq('Expired session token accessing /portal/student', '/portal/student', expiredToken, 307, '/login');
  await testReq('Revoked session token accessing /portal/faculty', '/portal/faculty', revokedToken, 307, '/login');
  await testReq('Tampered session token accessing /modules/students', '/modules/students', tamperedToken, 307, '/login');

  console.log('\n[2. System Administrator: Full Access to all 13 Supported Modules]');
  for (const slug of supportedModules) {
    await testReq(`SYSTEM_ADMIN accessing /modules/${slug}`, `/modules/${slug}`, adminToken, 200);
  }

  console.log('\n[3. Administrator Portal Navigation (Seamless Workspace Redirect)]');
  await testReq('SYSTEM_ADMIN accessing /portal/student (redirects to /modules/students)', '/portal/student', adminToken, 307, '/modules/students');
  await testReq('SYSTEM_ADMIN accessing /portal/faculty (redirects to /modules/faculty)', '/portal/faculty', adminToken, 307, '/modules/faculty');
  await testReq('ACADEMIC_ADMIN accessing /portal/student (redirects to /modules/students)', '/portal/student', hodToken, 307, '/modules/students');
  await testReq('ACADEMIC_ADMIN accessing /portal/faculty (redirects to /modules/faculty)', '/portal/faculty', hodToken, 307, '/modules/faculty');

  console.log('\n[4. Academic Administrator (HOD): Access to 13 Supported Modules]');
  for (const slug of hodModules) {
    await testReq(`ACADEMIC_ADMIN accessing /modules/${slug}`, `/modules/${slug}`, hodToken, 200);
  }
  await testReq('ACADEMIC_ADMIN accessing operational /modules/settings', '/modules/settings', hodToken, 200);

  console.log('\n[5. Faculty Member: Authorized Workspace & Pre-Stream Concealment]');
  await testReq('FACULTY_MEMBER accessing /portal/faculty', '/portal/faculty', facultyToken, 200);
  await testReq('FACULTY_MEMBER accessing /portal/student (cross-portal concealed as 404)', '/portal/student', facultyToken, 404, null, '404');
  await testReq('FACULTY_MEMBER accessing nested /portal/student/documents (concealed 404)', '/portal/student/documents', facultyToken, 404, null, '404');
  await testReq('FACULTY_MEMBER accessing administrative /modules/academics', '/modules/academics', facultyToken, 404, null, '404');
  await testReq('FACULTY_MEMBER accessing administrative /modules/students', '/modules/students', facultyToken, 404, null, '404');
  await testReq('FACULTY_MEMBER accessing administrative /modules/finance', '/modules/finance', facultyToken, 404, null, '404');
  await testReq('FACULTY_MEMBER accessing administrative /modules/notices', '/modules/notices', facultyToken, 404, null, '404');
  await testReq('FACULTY_MEMBER accessing nested /modules/students/cohort', '/modules/students/cohort', facultyToken, 404, null, '404');

  console.log('\n[6. Student Viewer: Authorized Workspace & Pre-Stream Concealment]');
  await testReq('STUDENT_VIEWER accessing /portal/student', '/portal/student', studentToken, 200);
  await testReq('STUDENT_VIEWER accessing /portal/faculty (cross-portal concealed as 404)', '/portal/faculty', studentToken, 404, null, '404');
  await testReq('STUDENT_VIEWER accessing nested /portal/faculty/roster (concealed 404)', '/portal/faculty/roster', studentToken, 404, null, '404');
  await testReq('STUDENT_VIEWER accessing administrative /modules/students', '/modules/students', studentToken, 404, null, '404');
  await testReq('STUDENT_VIEWER accessing administrative /modules/finance', '/modules/finance', studentToken, 404, null, '404');
  await testReq('STUDENT_VIEWER accessing administrative /modules/academics', '/modules/academics', studentToken, 404, null, '404');
  await testReq('STUDENT_VIEWER accessing administrative /modules/notices', '/modules/notices', studentToken, 404, null, '404');
  await testReq('STUDENT_VIEWER accessing nested /modules/finance/invoices', '/modules/finance/invoices', studentToken, 404, null, '404');

  console.log('\n[7. Excluded Modules (library, hostel, transport): Actual HTTP 404]');
  for (const slug of ['library', 'hostel', 'transport']) {
    await testReq(`SYSTEM_ADMIN accessing excluded /modules/${slug}`, `/modules/${slug}`, adminToken, 404, null, '404');
    await testReq(`STUDENT_VIEWER accessing excluded /modules/${slug}`, `/modules/${slug}`, studentToken, 404, null, '404');
  }

  console.log('\n[8. Unknown Modules: Actual HTTP 404]');
  await testReq('SYSTEM_ADMIN accessing /modules/unknown-slug', '/modules/unknown-slug', adminToken, 404, null, '404');
  await testReq('SYSTEM_ADMIN accessing /modules/sports', '/modules/sports', adminToken, 404, null, '404');
  await testReq('STUDENT_VIEWER accessing /modules/unknown-slug', '/modules/unknown-slug', studentToken, 404, null, '404');

  console.log('\n=================================================================');
  console.log(`REAL HTTP VERIFICATION SUMMARY: ${passedAssertions} PASSED, ${failedAssertions} FAILED`);
  console.log('=================================================================');

  await prisma.$disconnect();

  if (failedAssertions > 0) {
    process.exit(1);
  }
}

run().catch((err) => {
  console.error('Real HTTP verification aborted:', err);
  process.exit(1);
});
