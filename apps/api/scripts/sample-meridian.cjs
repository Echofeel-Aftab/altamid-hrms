/**
 * Idempotent demo seed for Meridian People Solutions Pvt. Ltd.
 * Owner sign-in: hr.admin@meridianpeople.in / MeridianDemo1!
 * Employee test accounts keep the CRM verification Gmail aliases.
 * Run from apps/api: node scripts/sample-meridian.cjs
 */
require('dotenv').config();
const { createCipheriv, randomBytes, randomUUID } = require('crypto');
const { mkdirSync, readFileSync, writeFileSync, existsSync } = require('fs');
const { join } = require('path');
const { PrismaClient } = require('@prisma/client');
const { hash } = require('bcryptjs');

const SLUG = 'meridian-people-solutions';
const COMPANY_NAME = 'Meridian People Solutions Pvt. Ltd.';
const LEGAL_NAME = 'Meridian People Solutions Private Limited';
const STATE = 'Maharashtra';
const CITY = 'Mumbai';
const OWNER_EMAIL = 'hr.admin@meridianpeople.in';
const OWNER_NAME = 'Ananya Krishnan';
const PASSWORD = 'MeridianDemo1!';
const COMPANY_PHONE = '+91 22 4963 2840';
const COMPANY_EMAIL = 'hello@meridianpeople.in';
const COMPANY_ADDRESS = '1204, Peninsula Business Park, Lower Parel, Mumbai 400013';
const prisma = new PrismaClient();

function seal(plain, key) {
  if (!plain) return '';
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
}

function dataKey() {
  const key = Buffer.from(readFileSync(join(process.cwd(), 'storage', 'data.key'), 'utf8').trim(), 'base64url');
  if (key.length !== 32) throw new Error('storage/data.key must be the API data key.');
  return key;
}

function ensureDataKey() {
  const dir = join(process.cwd(), 'storage');
  const path = join(dir, 'data.key');
  mkdirSync(dir, { recursive: true });
  if (!existsSync(path)) writeFileSync(path, randomBytes(32).toString('base64url'));
  return dataKey();
}

function todayInIndia() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

async function ensureMeridianCompany() {
  const passwordHash = await hash(PASSWORD, 12);
  const today = todayInIndia();
  const [ownerFirst, ...ownerRest] = OWNER_NAME.split(' ');
  return prisma.$transaction(async (tx) => {
    const company = await tx.company.create({
      data: {
        name: COMPANY_NAME,
        legalName: LEGAL_NAME,
        slug: SLUG,
        state: STATE,
        city: CITY,
        instanceId: randomUUID(),
        planCode: 'essentials',
      },
    });
    const outlet = await tx.outlet.create({
      data: { companyId: company.id, name: 'Head office', code: 'HO', country: 'IN', state: STATE, city: CITY },
    });
    const location = await tx.location.create({
      data: { companyId: company.id, outletId: outlet.id, name: 'Head office', state: STATE, city: CITY },
    });
    const department = await tx.department.create({
      data: { companyId: company.id, outletId: outlet.id, name: 'General' },
    });
    const designation = await tx.designation.create({
      data: { companyId: company.id, name: 'Team member' },
    });
    const employee = await tx.employee.create({
      data: {
        companyId: company.id,
        outletId: outlet.id,
        code: 'EMP001',
        firstName: ownerFirst || OWNER_NAME,
        lastName: ownerRest.join(' '),
        email: OWNER_EMAIL,
        phone: COMPANY_PHONE,
        workerType: 'employee',
        status: 'active',
        departmentId: department.id,
        designationId: designation.id,
        locationId: location.id,
        dateOfJoining: today,
        address: COMPANY_ADDRESS,
      },
    });
    const user = await tx.user.create({
      data: {
        companyId: company.id,
        email: OWNER_EMAIL,
        passwordHash,
        name: OWNER_NAME,
        role: 'owner',
        master: true,
        employeeId: employee.id,
      },
    });
    await tx.leaveType.createMany({
      data: [
        { companyId: company.id, outletId: outlet.id, name: 'Casual leave', code: 'CL', paid: true, daysPerYear: 12 },
        { companyId: company.id, outletId: outlet.id, name: 'Sick leave', code: 'SL', paid: true, daysPerYear: 12 },
        { companyId: company.id, outletId: outlet.id, name: 'Earned leave', code: 'EL', paid: true, daysPerYear: 18 },
        { companyId: company.id, outletId: outlet.id, name: 'Unpaid leave', code: 'LWP', paid: false, daysPerYear: 0 },
      ],
    });
    await tx.announcement.create({
      data: {
        companyId: company.id,
        title: 'Welcome to Altamid HRMS',
        body: 'Add your people, then let them punch in and apply for leave from My day. Payroll calculation is the next release, so nothing here invents a salary.',
        pinned: true,
        outletId: null,
        authorId: user.id,
        authorName: OWNER_NAME,
      },
    });
    await tx.auditEvent.create({
      data: {
        companyId: company.id,
        outletId: null,
        actorId: user.id,
        action: 'company.start',
        entity: 'company',
        entityId: company.id,
      },
    });
    return company;
  });
}

function at(day, time) {
  return new Date(`${day}T${time}:00+05:30`);
}

function handbookPdf() {
  const stream = 'BT /F1 16 Tf 72 720 Td (Meridian People Solutions handbook. Sample for testing.) Tj ET';
  const objects = [
    '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj',
    '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj',
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj',
    `4 0 obj<</Length ${stream.length}>>stream\n${stream}\nendstream endobj`,
    '5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj',
  ];
  let body = '%PDF-1.4\n';
  const offsets = [0];
  for (const object of objects) {
    offsets.push(body.length);
    body += object + '\n';
  }
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let index = 1; index <= objects.length; index += 1) {
    body += `${String(offsets[index]).padStart(10, '0')} 00000 n \n`;
  }
  body += `trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(body);
}

async function main() {
  const key = ensureDataKey();
  let company = await prisma.company.findUnique({ where: { slug: SLUG } });
  if (!company) company = await ensureMeridianCompany();
  else {
    company = await prisma.company.update({
      where: { id: company.id },
      data: { name: COMPANY_NAME, legalName: LEGAL_NAME, city: CITY, state: STATE },
    });
  }
  const owner = await prisma.user.findUnique({ where: { email: OWNER_EMAIL } });
  if (!owner || owner.companyId !== company.id) {
    throw new Error(`Meridian owner sign-in was not found (${OWNER_EMAIL}).`);
  }
  const passwordHash = await hash(PASSWORD, 12);
  const companyId = company.id;

  const department = await named(prisma.department, companyId, [
    ['People', {}],
    ['Engineering', {}],
    ['Finance', {}],
    ['Sales', {}],
    ['Operations', {}],
    ['Customer success', {}],
    ['IT', {}],
  ]);
  const designation = await named(prisma.designation, companyId, [
    ['HR manager', {}],
    ['Engineering manager', {}],
    ['Software engineer', {}],
    ['Payroll specialist', {}],
    ['Accountant', {}],
    ['Sales executive', {}],
    ['Intern', {}],
    ['Contractor', {}],
    ['HR executive', {}],
    ['HR coordinator', {}],
    ['Team lead', {}],
    ['Sales manager', {}],
    ['Finance manager', {}],
    ['QA engineer', {}],
    ['Director', {}],
    ['VP engineering', {}],
    ['Founder', {}],
    ['IT support', {}],
    ['Office admin', {}],
    ['Facilities associate', {}],
    ['Operations manager', {}],
    ['Customer success manager', {}],
    ['Support specialist', {}],
    ['Recruiter', {}],
  ]);
  const location = await named(prisma.location, companyId, [
    ['Kochi', { state: 'Kerala', city: 'Kochi' }],
    ['Bengaluru', { state: 'Karnataka', city: 'Bengaluru' }],
    ['Pune', { state: 'Maharashtra', city: 'Pune' }],
  ]);

  const people = [
    ['smtpemailforms@gmail.com', 'EMP003', 'Meera', 'Iyer', 'hr', 'employee', 'active', 'People', 'HR manager', 'Head office', null, '2024-04-01', '', 'PEOPLE', 'Female', '1990-11-15', 'HRMSX1003A', '501000000003'],
    ['smtpemailforms+divya@gmail.com', 'EMP013', 'Divya', 'Rao', 'hr', 'employee', 'active', 'People', 'HR executive', 'Head office', 'smtpemailforms@gmail.com', '2024-11-18', '', 'PEOPLE', 'Female', '1993-02-08', 'HRMSX1013A', '501000000013'],
    ['khanaftab05004+farhan@gmail.com', 'EMP014', 'Farhan', 'Qureshi', 'hr', 'employee', 'active', 'People', 'HR coordinator', 'Kochi', 'smtpemailforms@gmail.com', '2025-07-01', '', 'PEOPLE', 'Male', '1994-10-22', 'HRMSX1014A', '501000000014'],
    ['khanaftab05004@gmail.com', 'EMP004', 'Rohan', 'Desai', 'manager', 'employee', 'active', 'Engineering', 'Engineering manager', 'Bengaluru', null, '2023-11-13', '', 'ENG', 'Male', '1988-11-02', 'HRMSX1004A', '501000000004'],
    ['rehanmalik4511+nikhil@gmail.com', 'EMP015', 'Nikhil', 'Shah', 'manager', 'employee', 'active', 'Engineering', 'Team lead', 'Bengaluru', 'khanaftab05004@gmail.com', '2024-02-12', '', 'ENG', 'Male', '1991-04-17', 'HRMSX1015A', '501000000015'],
    ['khanaftab499@gmail.com', 'EMP005', 'Kavya', 'Nair', 'employee', 'employee', 'active', 'Engineering', 'Software engineer', 'Bengaluru', 'rehanmalik4511+nikhil@gmail.com', '2025-01-15', '', 'ENG', 'Female', '1996-11-13', 'HRMSX1005A', '501000000005'],
    ['rehanmalik4511@gmail.com', 'EMP006', 'Arjun', 'Patel', 'employee', 'employee', 'active', 'Engineering', 'Software engineer', 'Kochi', 'rehanmalik4511+nikhil@gmail.com', '2025-08-04', '', 'ENG', 'Male', '1995-11-12', 'HRMSX1006A', '501000000006'],
    ['obaidkhanyt@gmail.com', 'EMP010', 'Ishaan', 'Gupta', 'employee', 'intern', 'onboarding', 'Engineering', 'Intern', 'Bengaluru', 'rehanmalik4511+nikhil@gmail.com', '2026-11-02', '', 'ENG', 'Male', '2002-05-11', '', ''],
    ['khanaftab499+pooja@gmail.com', 'EMP016', 'Pooja', 'Reddy', 'employee', 'employee', 'active', 'Engineering', 'Software engineer', 'Bengaluru', 'rehanmalik4511+nikhil@gmail.com', '2025-03-10', '', 'ENG', 'Female', '1997-06-02', 'HRMSX1016A', '501000000016'],
    ['khanaftab499+aditya@gmail.com', 'EMP017', 'Aditya', 'Joshi', 'employee', 'employee', 'active', 'Engineering', 'QA engineer', 'Bengaluru', 'rehanmalik4511+nikhil@gmail.com', '2025-06-23', '', 'ENG', 'Male', '1996-12-14', 'HRMSX1017A', '501000000017'],
    ['aftabalamkhanofficial@gmail.com', 'EMP012', 'Suresh', 'Kumar', 'employee', 'employee', 'exited', 'Engineering', 'Software engineer', 'Bengaluru', 'rehanmalik4511+nikhil@gmail.com', '2022-03-01', '2026-08-31', 'ENG', 'Male', '1985-02-17', 'HRMSX1012A', '501000000012'],
    ['fitnessplusbody+sneha@gmail.com', 'EMP018', 'Sneha', 'Kapoor', 'manager', 'employee', 'active', 'Engineering', 'Team lead', 'Bengaluru', 'khanaftab05004@gmail.com', '2024-05-06', '', 'ENG', 'Female', '1992-08-19', 'HRMSX1018A', '501000000018'],
    ['rehanmalik4511+kabir@gmail.com', 'EMP019', 'Kabir', 'Singh', 'employee', 'employee', 'active', 'Engineering', 'Software engineer', 'Kochi', 'fitnessplusbody+sneha@gmail.com', '2025-09-15', '', 'ENG', 'Male', '1995-01-28', 'HRMSX1019A', '501000000019'],
    ['rehanmalik4511+myra@gmail.com', 'EMP020', 'Myra', 'Dsouza', 'employee', 'employee', 'active', 'Engineering', 'Software engineer', 'Bengaluru', 'fitnessplusbody+sneha@gmail.com', '2026-01-20', '', 'ENG', 'Female', '1998-04-04', 'HRMSX1020A', '501000000020'],
    ['obaidkhanyt+dev@gmail.com', 'EMP021', 'Devansh', 'Jain', 'employee', 'employee', 'onboarding', 'Engineering', 'Software engineer', 'Bengaluru', 'fitnessplusbody+sneha@gmail.com', '2026-11-06', '', 'ENG', 'Male', '2001-09-30', '', ''],
    ['obaidkhanyt+imran@gmail.com', 'EMP022', 'Imran', 'Khan', 'manager', 'employee', 'active', 'Sales', 'Sales manager', 'Kochi', null, '2023-09-04', '', 'SALES', 'Male', '1989-07-11', 'HRMSX1022A', '501000000022'],
    ['haymurcreations+tara@gmail.com', 'EMP023', 'Tara', 'Bose', 'manager', 'employee', 'active', 'Sales', 'Team lead', 'Kochi', 'obaidkhanyt+imran@gmail.com', '2024-08-19', '', 'SALES', 'Female', '1993-11-25', 'HRMSX1023A', '501000000023'],
    ['fitnessplusbody@gmail.com', 'EMP009', 'Ananya', 'Das', 'employee', 'employee', 'active', 'Sales', 'Sales executive', 'Kochi', 'haymurcreations+tara@gmail.com', '2026-02-16', '', 'SALES', 'Female', '1997-11-14', 'HRMSX1009A', '501000000009'],
    ['haymurcreations@gmail.com', 'EMP011', 'Priya', 'Menon', 'employee', 'contractor', 'active', 'Sales', 'Contractor', 'Kochi', 'haymurcreations+tara@gmail.com', '2026-10-06', '', 'SALES', 'Female', '1994-08-25', '', ''],
    ['fitnessplusbody+rohit@gmail.com', 'EMP024', 'Rohit', 'Malhotra', 'employee', 'employee', 'active', 'Sales', 'Sales executive', 'Bengaluru', 'haymurcreations+tara@gmail.com', '2026-11-09', '', 'SALES', 'Male', '1996-05-16', 'HRMSX1024A', '501000000024'],
    ['haymurcreations+kiara@gmail.com', 'EMP025', 'Kiara', 'Sen', 'employee', 'employee', 'active', 'Sales', 'Sales executive', 'Kochi', 'haymurcreations+tara@gmail.com', '2026-10-20', '', 'SALES', 'Female', '1999-02-02', 'HRMSX1025A', '501000000025'],
    ['altafhusainkhan35+leela@gmail.com', 'EMP026', 'Leela', 'Nambiar', 'manager', 'employee', 'active', 'Finance', 'Finance manager', 'Head office', null, '2023-01-16', '', 'FIN', 'Female', '1987-12-09', 'HRMSX1026A', '501000000026'],
    ['neha@altamidsolutions.com', 'EMP007', 'Neha', 'Shah', 'payroll', 'employee', 'active', 'Finance', 'Payroll specialist', 'Head office', 'altafhusainkhan35+leela@gmail.com', '2024-01-08', '', 'FIN', 'Female', '1991-11-11', 'HRMSX1007A', '501000000007'],
    ['altafhusainkhan35@gmail.com', 'EMP008', 'Vikram', 'Rao', 'accountant', 'employee', 'active', 'Finance', 'Accountant', 'Head office', 'altafhusainkhan35+leela@gmail.com', '2024-09-02', '', 'FIN', 'Male', '1987-07-19', 'HRMSX1008A', '501000000008'],
    // Extra roles so every ladder role has someone to sign in as (password MeridianDemo1!).
    ['founder@meridianpeople.in', 'EMP030', 'Ravi', 'Menon', 'founder', 'employee', 'active', 'People', 'Founder', 'Head office', null, '2019-04-01', '', 'EXEC', 'Male', '1978-03-12', 'HRMSX1030A', '501000000030'],
    ['vp.eng@meridianpeople.in', 'EMP031', 'Shalini', 'Iyer', 'vp', 'employee', 'active', 'Engineering', 'VP engineering', 'Bengaluru', 'founder@meridianpeople.in', '2021-06-01', '', 'ENG', 'Female', '1982-09-18', 'HRMSX1031A', '501000000031'],
    ['director.ops@meridianpeople.in', 'EMP032', 'Harish', 'Pillai', 'director', 'employee', 'active', 'Operations', 'Director', 'Head office', 'founder@meridianpeople.in', '2022-02-14', '', 'OPS', 'Male', '1980-05-22', 'HRMSX1032A', '501000000032'],
    ['teamlead.cs@meridianpeople.in', 'EMP033', 'Nisha', 'Verghese', 'team-lead', 'employee', 'active', 'Customer success', 'Team lead', 'Pune', 'director.ops@meridianpeople.in', '2024-03-11', '', 'CS', 'Female', '1992-07-07', 'HRMSX1033A', '501000000033'],
    ['it.desk@meridianpeople.in', 'EMP034', 'Aman', 'Saxena', 'it', 'employee', 'active', 'IT', 'IT support', 'Head office', 'director.ops@meridianpeople.in', '2024-06-03', '', 'IT', 'Male', '1995-12-01', 'HRMSX1034A', '501000000034'],
    ['admin.office@meridianpeople.in', 'EMP035', 'Beena', 'Thomas', 'admin', 'employee', 'active', 'Operations', 'Office admin', 'Head office', 'director.ops@meridianpeople.in', '2023-08-21', '', 'OPS', 'Female', '1989-01-30', 'HRMSX1035A', '501000000035'],
    ['facilities@meridianpeople.in', 'EMP036', 'Joseph', 'Dsouza', 'maintenance', 'employee', 'active', 'Operations', 'Facilities associate', 'Kochi', 'admin.office@meridianpeople.in', '2025-01-06', '', 'OPS', 'Male', '1990-10-10', 'HRMSX1036A', '501000000036'],
    ['ops.manager@meridianpeople.in', 'EMP037', 'Gayatri', 'Rao', 'manager', 'employee', 'active', 'Operations', 'Operations manager', 'Pune', 'director.ops@meridianpeople.in', '2023-05-15', '', 'OPS', 'Female', '1988-04-25', 'HRMSX1037A', '501000000037'],
    ['cs.manager@meridianpeople.in', 'EMP038', 'Vivek', 'Banerjee', 'manager', 'employee', 'active', 'Customer success', 'Customer success manager', 'Pune', 'director.ops@meridianpeople.in', '2023-11-20', '', 'CS', 'Male', '1986-08-08', 'HRMSX1038A', '501000000038'],
    ['cs.one@meridianpeople.in', 'EMP039', 'Aisha', 'Khan', 'employee', 'employee', 'active', 'Customer success', 'Support specialist', 'Pune', 'teamlead.cs@meridianpeople.in', '2025-04-14', '', 'CS', 'Female', '1998-03-19', 'HRMSX1039A', '501000000039'],
    ['cs.two@meridianpeople.in', 'EMP040', 'Rahul', 'Verma', 'employee', 'employee', 'active', 'Customer success', 'Support specialist', 'Bengaluru', 'teamlead.cs@meridianpeople.in', '2025-08-01', '', 'CS', 'Male', '1997-11-11', 'HRMSX1040A', '501000000040'],
    ['it.two@meridianpeople.in', 'EMP041', 'Sana', 'Sheikh', 'it', 'employee', 'active', 'IT', 'IT support', 'Bengaluru', 'it.desk@meridianpeople.in', '2025-09-08', '', 'IT', 'Female', '1996-06-16', 'HRMSX1041A', '501000000041'],
    ['payroll.two@meridianpeople.in', 'EMP042', 'Deepa', 'Kulkarni', 'payroll', 'employee', 'active', 'Finance', 'Payroll specialist', 'Head office', 'altafhusainkhan35+leela@gmail.com', '2025-02-17', '', 'FIN', 'Female', '1993-09-03', 'HRMSX1042A', '501000000042'],
    ['accounts.two@meridianpeople.in', 'EMP043', 'Manish', 'Agarwal', 'accountant', 'employee', 'active', 'Finance', 'Accountant', 'Head office', 'altafhusainkhan35+leela@gmail.com', '2025-05-12', '', 'FIN', 'Male', '1991-12-28', 'HRMSX1043A', '501000000043'],
    ['recruiter@meridianpeople.in', 'EMP044', 'Lara', 'Fernandes', 'hr', 'employee', 'active', 'People', 'Recruiter', 'Head office', 'smtpemailforms@gmail.com', '2025-07-21', '', 'PEOPLE', 'Female', '1994-05-05', 'HRMSX1044A', '501000000044'],
    ['ops.intern@meridianpeople.in', 'EMP045', 'Yash', 'Mehta', 'employee', 'intern', 'onboarding', 'Operations', 'Intern', 'Pune', 'ops.manager@meridianpeople.in', '2026-12-01', '', 'OPS', 'Male', '2003-02-14', '', ''],
    ['sales.contractor@meridianpeople.in', 'EMP046', 'Omar', 'Farooq', 'employee', 'contractor', 'active', 'Sales', 'Contractor', 'Bengaluru', 'obaidkhanyt+imran@gmail.com', '2026-09-01', '', 'SALES', 'Male', '1992-08-22', '', ''],
    ['exited.ops@meridianpeople.in', 'EMP047', 'Preeti', 'Das', 'employee', 'employee', 'exited', 'Operations', 'Office admin', 'Kochi', 'admin.office@meridianpeople.in', '2021-01-11', '2026-09-30', 'OPS', 'Female', '1984-07-17', 'HRMSX1047A', '501000000047'],
    ['eng.three@meridianpeople.in', 'EMP048', 'Tanvi', 'Ghosh', 'employee', 'employee', 'active', 'Engineering', 'Software engineer', 'Pune', 'fitnessplusbody+sneha@gmail.com', '2026-03-02', '', 'ENG', 'Female', '1999-01-09', 'HRMSX1048A', '501000000048'],
    ['eng.four@meridianpeople.in', 'EMP049', 'Karan', 'Malik', 'team-lead', 'employee', 'active', 'Engineering', 'Team lead', 'Kochi', 'khanaftab05004@gmail.com', '2024-09-09', '', 'ENG', 'Male', '1990-10-05', 'HRMSX1049A', '501000000049'],
    ['eng.five@meridianpeople.in', 'EMP050', 'Isha', 'Bhat', 'employee', 'employee', 'active', 'Engineering', 'QA engineer', 'Kochi', 'eng.four@meridianpeople.in', '2025-11-03', '', 'ENG', 'Female', '1998-08-27', 'HRMSX1050A', '501000000050'],
  ];

  const phones = {
    'smtpemailforms@gmail.com': '+91 97736 45783',
    'khanaftab05004@gmail.com': '+91 96640 45004',
    'khanaftab499@gmail.com': '+91 96640 45004',
    'rehanmalik4511@gmail.com': '+91 96640 45004',
    'neha@altamidsolutions.com': '+91 98100 33333',
    'altafhusainkhan35@gmail.com': '+91 97736 45783',
    'fitnessplusbody@gmail.com': '+91 97736 45783',
    'obaidkhanyt@gmail.com': '+91 84337 65662',
    'haymurcreations@gmail.com': '+91 96640 45004',
    'aftabalamkhanofficial@gmail.com': '+91 97736 45783',
  };
  const phoneFor = (email) => {
    if (phones[email]) return phones[email];
    const local = email.split('@')[0].split('+')[0];
    if (local.startsWith('obaid')) return '+91 84337 65662';
    if (local.startsWith('neha')) return '+91 98100 33333';
    if (local.startsWith('khanaftab') || local.startsWith('rehan') || local.startsWith('haymur')) return '+91 96640 45004';
    return '+91 97736 45783';
  };
  const headOffice = await prisma.location.findFirst({ where: { companyId, name: 'Head office' } });
  const ids = {};
  for (const row of people) {
    const [email, code, firstName, lastName, role, workerType, status, dept, title, loc, managerEmail, dateOfJoining, dateOfExit, costCentre, gender, dateOfBirth, pan, bank] = row;
    const managerId = managerEmail ? ids[managerEmail] : owner.employeeId;
    const existing = await prisma.employee.findFirst({ where: { companyId, code } });
    const data = {
      firstName,
      lastName,
      email,
      phone: phoneFor(email),
      workerType,
      status,
      departmentId: department[dept],
      designationId: designation[title],
      locationId: loc === 'Head office' ? headOffice.id : location[loc],
      managerId,
      costCentre,
      dateOfJoining,
      dateOfExit,
      gender,
      dateOfBirth,
      panEnc: seal(pan, key),
      bankEnc: seal(bank, key),
      ifscEnc: bank ? seal('TEST0000001', key) : '',
      bankName: bank ? 'Sample Bank' : '',
    };
    const employee = existing
      ? await prisma.employee.update({ where: { id: existing.id }, data })
      : await prisma.employee.create({ data: { companyId, code, ...data } });
    ids[email] = employee.id;
    const linked = await prisma.user.findFirst({ where: { employeeId: employee.id } });
    const byEmail = await prisma.user.findUnique({ where: { email } });
    const user = linked || byEmail;
    const userData = {
      email,
      companyId,
      name: `${firstName} ${lastName}`,
      role,
      active: status !== 'exited',
      employeeId: employee.id,
      passwordHash,
    };
    if (!user) await prisma.user.create({ data: userData });
    else if (user.companyId === companyId) await prisma.user.update({ where: { id: user.id }, data: userData });
  }

  const teamMember = await prisma.designation.findFirst({ where: { companyId, name: 'Team member' } });
  const asha = await prisma.employee.findFirst({ where: { companyId, code: 'EMP002' } });
  if (asha && teamMember) {
    await prisma.employee.update({
      where: { id: asha.id },
      data: { managerId: ids['smtpemailforms@gmail.com'], departmentId: department.People, designationId: teamMember.id, locationId: headOffice.id },
    });
  }
  if (owner.employeeId && designation.Director) {
    await prisma.employee.update({ where: { id: owner.employeeId }, data: { designationId: designation.Director } });
  }

  const types = Object.fromEntries((await prisma.leaveType.findMany({ where: { companyId } })).map((row) => [row.code, row.id]));
  const leaves = [
    ['khanaftab499@gmail.com', 'CL', '2026-11-04', '2026-11-04', 1, 'full', 'approved', 'Family visit.', ''],
    ['khanaftab499@gmail.com', 'SL', '2026-11-20', '2026-11-20', 1, 'full', 'pending', 'Fever.', ''],
    ['khanaftab05004@gmail.com', 'EL', '2026-10-14', '2026-10-16', 3, 'full', 'approved', 'Travel.', ''],
    ['rehanmalik4511@gmail.com', 'CL', '2026-11-06', '2026-11-06', 1, 'half', 'pending', 'Bank work in the afternoon.', ''],
    ['fitnessplusbody@gmail.com', 'SL', '2026-11-06', '2026-11-06', 1, 'half', 'approved', 'Clinic visit.', ''],
    ['neha@altamidsolutions.com', 'CL', '2026-11-02', '2026-11-02', 1, 'full', 'rejected', 'Personal work.', 'Please use a planned day.'],
    ['altafhusainkhan35@gmail.com', 'LWP', '2026-11-25', '2026-11-25', 1, 'full', 'pending', 'Personal errand.', ''],
    ['smtpemailforms@gmail.com', 'EL', '2026-12-01', '2026-12-03', 3, 'full', 'pending', 'Year-end travel.', ''],
    ['smtpemailforms+divya@gmail.com', 'CL', '2026-11-19', '2026-11-19', 1, 'full', 'pending', 'Family function.', ''],
    ['khanaftab05004+farhan@gmail.com', 'SL', '2026-11-05', '2026-11-05', 1, 'full', 'approved', 'Fever.', ''],
    ['rehanmalik4511+nikhil@gmail.com', 'EL', '2026-12-08', '2026-12-10', 3, 'full', 'pending', 'Travel after the release.', ''],
    ['fitnessplusbody+sneha@gmail.com', 'CL', '2026-11-27', '2026-11-27', 1, 'full', 'pending', 'Personal work.', ''],
    ['khanaftab499+pooja@gmail.com', 'CL', '2026-11-03', '2026-11-03', 1, 'full', 'approved', 'Home town visit.', ''],
    ['khanaftab499+aditya@gmail.com', 'SL', '2026-11-24', '2026-11-24', 1, 'full', 'pending', 'Dental appointment.', ''],
    ['rehanmalik4511+kabir@gmail.com', 'EL', '2026-10-20', '2026-10-21', 2, 'full', 'approved', 'Long weekend.', ''],
    ['rehanmalik4511+myra@gmail.com', 'CL', '2026-11-12', '2026-11-12', 1, 'half', 'pending', 'Bank work.', ''],
    ['obaidkhanyt+dev@gmail.com', 'CL', '2026-11-26', '2026-11-26', 1, 'full', 'pending', 'Joining formalities.', ''],
    ['obaidkhanyt+imran@gmail.com', 'EL', '2026-09-16', '2026-09-17', 2, 'full', 'approved', 'Client travel.', ''],
    ['haymurcreations+tara@gmail.com', 'CL', '2026-11-27', '2026-11-27', 1, 'full', 'pending', 'School function.', ''],
    ['fitnessplusbody+rohit@gmail.com', 'CL', '2026-12-04', '2026-12-04', 1, 'full', 'pending', 'Personal work.', ''],
    ['haymurcreations+kiara@gmail.com', 'SL', '2026-11-11', '2026-11-11', 1, 'full', 'approved', 'Clinic visit.', ''],
    ['altafhusainkhan35+leela@gmail.com', 'CL', '2026-12-11', '2026-12-11', 1, 'full', 'pending', 'Personal work.', ''],
    ['neha@altamidsolutions.com', 'EL', '2026-12-15', '2026-12-16', 2, 'full', 'pending', 'Year-end leave.', ''],
  ];
  for (const [email, code, startsOn, endsOn, days, portion, status, reason, reviewNote] of leaves) {
    const found = await prisma.leaveRequest.findFirst({ where: { employeeId: ids[email], leaveTypeId: types[code], startsOn } });
    const data = {
      endsOn, days, portion, reason, status, reviewNote,
      reviewerId: status === 'pending' ? '' : owner.id,
      decidedAt: status === 'pending' ? null : at('2026-11-07', '10:00'),
    };
    if (found) await prisma.leaveRequest.update({ where: { id: found.id }, data });
    else await prisma.leaveRequest.create({ data: { companyId, employeeId: ids[email], leaveTypeId: types[code], startsOn, ...data } });
  }

  const present = [
    ['khanaftab499@gmail.com', ['2026-11-02', '2026-11-05', '2026-11-06', '2026-11-10', '2026-11-11', '2026-11-12']],
    ['khanaftab05004@gmail.com', ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12']],
    ['rehanmalik4511@gmail.com', ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-09', '2026-11-10', '2026-11-11', '2026-11-12']],
    ['smtpemailforms@gmail.com', ['2026-11-10', '2026-11-11', '2026-11-12']],
    ['fitnessplusbody@gmail.com', ['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-05', '2026-11-10', '2026-11-11', '2026-11-12']],
    ['neha@altamidsolutions.com', ['2026-11-10', '2026-11-11', '2026-11-12']],
  ];
  for (const [email, days] of present) {
    for (const day of days) await pair(companyId, ids[email], day, 'web', '');
  }
  await onePunch(companyId, ids['khanaftab499@gmail.com'], '2026-11-09', 'in', 'web', '');
  await onePunch(companyId, ids['altafhusainkhan35@gmail.com'], '2026-11-11', 'in', 'web', '');
  for (const email of ['khanaftab499@gmail.com', 'khanaftab05004@gmail.com', 'rehanmalik4511@gmail.com', 'smtpemailforms@gmail.com', 'rehanmalik4511+nikhil@gmail.com', 'fitnessplusbody+sneha@gmail.com', 'obaidkhanyt+imran@gmail.com', 'haymurcreations+tara@gmail.com', 'altafhusainkhan35+leela@gmail.com', 'khanaftab499+pooja@gmail.com', 'rehanmalik4511+kabir@gmail.com']) {
    await onePunch(companyId, ids[email], '2026-11-13', 'in', 'web', '');
  }
  for (const email of ['rehanmalik4511+nikhil@gmail.com', 'fitnessplusbody+sneha@gmail.com', 'obaidkhanyt+imran@gmail.com', 'haymurcreations+tara@gmail.com', 'altafhusainkhan35+leela@gmail.com', 'khanaftab499+pooja@gmail.com', 'rehanmalik4511+kabir@gmail.com', 'smtpemailforms+divya@gmail.com']) {
    await pair(companyId, ids[email], '2026-11-10', 'web', '');
    await pair(companyId, ids[email], '2026-11-11', 'web', '');
    await pair(companyId, ids[email], '2026-11-12', 'web', '');
  }
  await pair(companyId, ids['fitnessplusbody@gmail.com'], '2026-10-29', 'regularization', 'Regularized');

  const times = [
    ['khanaftab499@gmail.com', 'wfh', '2026-11-03', 'approved', '09:30', '18:30', '', 'Home', 'Home with a delivery.'],
    ['khanaftab499@gmail.com', 'extratime', '2026-11-10', 'pending', '', '', '2', '', 'Release cut.'],
    ['rehanmalik4511@gmail.com', 'regularization', '2026-11-05', 'pending', '09:30', '18:30', '', '', 'Forgot to punch.'],
    ['khanaftab05004@gmail.com', 'onduty', '2026-11-21', 'pending', '', '', '', 'Client office, Bengaluru', 'Client workshop.'],
    ['fitnessplusbody@gmail.com', 'regularization', '2026-10-29', 'approved', '09:30', '18:30', '', '', 'Missed punch on a client day.'],
    ['haymurcreations@gmail.com', 'wfh', '2026-11-16', 'pending', '09:30', '18:30', '', 'Home', 'Working from Kochi.'],
    ['smtpemailforms+divya@gmail.com', 'wfh', '2026-11-30', 'pending', '09:30', '18:30', '', 'Home', 'Working from home.'],
    ['khanaftab05004+farhan@gmail.com', 'onduty', '2026-11-10', 'approved', '', '', '', 'Kochi office', 'Campus visit.'],
    ['rehanmalik4511+nikhil@gmail.com', 'regularization', '2026-11-09', 'pending', '09:30', '18:30', '', '', 'Forgot to punch.'],
    ['fitnessplusbody+sneha@gmail.com', 'extratime', '2026-11-12', 'pending', '', '', '1.5', '', 'Release support.'],
    ['khanaftab499+pooja@gmail.com', 'wfh', '2026-11-23', 'pending', '09:30', '18:30', '', 'Home', 'Home delivery day.'],
    ['khanaftab499+aditya@gmail.com', 'onduty', '2026-11-26', 'pending', '', '', '', 'Client office, Kochi', 'QA at the client site.'],
    ['rehanmalik4511+kabir@gmail.com', 'regularization', '2026-11-04', 'pending', '09:30', '18:30', '', '', 'Badge failed at the gate.'],
    ['rehanmalik4511+myra@gmail.com', 'extratime', '2026-11-10', 'approved', '', '', '2', '', 'Deploy window.'],
    ['obaidkhanyt+imran@gmail.com', 'onduty', '2026-12-02', 'pending', '', '', '', 'Client office, Kochi', 'Quarterly review.'],
    ['haymurcreations+tara@gmail.com', 'wfh', '2026-11-19', 'pending', '09:30', '18:30', '', 'Home', 'Calls from home.'],
    ['fitnessplusbody+rohit@gmail.com', 'regularization', '2026-11-05', 'pending', '09:30', '18:30', '', '', 'Missed the punch.'],
    ['haymurcreations+kiara@gmail.com', 'wfh', '2026-11-03', 'approved', '09:30', '18:30', '', 'Home', 'First week from home.'],
    ['altafhusainkhan35+leela@gmail.com', 'extratime', '2026-11-11', 'pending', '', '', '1', '', 'Month-end close.'],
    ['neha@altamidsolutions.com', 'onduty', '2026-11-27', 'pending', '', '', '', 'Bank, Fort', 'Salary file at the bank.'],
  ];
  for (const [email, kind, day, status, inTime, outTime, hours, place, reason] of times) {
    const found = await prisma.attendanceRequest.findFirst({ where: { employeeId: ids[email], kind, day } });
    const data = {
      status, inTime, outTime, hours, place, reason, endsOn: '',
      reviewerId: status === 'pending' ? '' : owner.id,
      reviewNote: '',
      decidedAt: status === 'pending' ? null : at('2026-11-07', '11:00'),
    };
    if (found) await prisma.attendanceRequest.update({ where: { id: found.id }, data });
    else await prisma.attendanceRequest.create({ data: { companyId, employeeId: ids[email], kind, day, ...data } });
  }

  for (const [day, name] of [
    ['2026-01-01', 'New year holiday'],
    ['2026-01-26', 'Republic Day'],
    ['2026-03-31', 'Financial year close'],
    ['2026-08-15', 'Independence Day'],
    ['2026-10-02', 'Gandhi Jayanti'],
    ['2026-12-25', 'Year-end holiday'],
  ]) {
    const found = await prisma.holiday.findFirst({ where: { companyId, day } });
    if (!found) await prisma.holiday.create({ data: { companyId, day, name } });
  }

  const notes = [
    ['November office note', `Mumbai head office (${COMPANY_ADDRESS}), Kochi and Bengaluru centres both work the 09:30 to 18:30 shift. Sunday is the weekly off. People team: ${COMPANY_EMAIL}, ${COMPANY_PHONE}.`, true, 'all', '', ''],
    ['Engineering standup', 'Standup is at 10:00 on weekdays.', false, 'department', 'Engineering', ''],
    ['Bengaluru visitors', 'Visitors sign in at the ground-floor desk.', false, 'location', '', 'Bengaluru'],
  ];
  for (const [title, body, pinned, audience, dept, loc] of notes) {
    const found = await prisma.announcement.findFirst({ where: { companyId, title } });
    const data = {
      body, pinned, audience, authorId: owner.id, authorName: owner.name, expiresOn: '2026-12-31',
      departmentId: dept ? department[dept] : null,
      locationId: loc ? location[loc] : null,
    };
    if (found) await prisma.announcement.update({ where: { id: found.id }, data });
    else await prisma.announcement.create({ data: { companyId, title, ...data } });
  }

  await opening(companyId, {
    code: 'JOB002', title: 'Software engineer', department: 'Engineering', location: 'Bengaluru', workplace: 'hybrid',
    description: 'Build React and TypeScript product features with the Bengaluru engineering team. Work with design and QA on releases.',
    requirements: '• React\n• TypeScript\n• Two years of product work\n• GraphQL experience is useful\n• Portfolio or GitHub link',
    internal: true, referral: true, status: 'open',
  });
  await opening(companyId, {
    code: 'JOB003', title: 'Office assistant', department: 'People', location: 'Kochi', workplace: 'office',
    description: 'This role is closed and kept so the hiring list can show a closed job.',
    requirements: '', internal: false, referral: false, status: 'closed',
  });
  await opening(companyId, {
    code: 'JOB004', title: 'Product designer', department: 'Engineering', location: 'Bengaluru', workplace: 'hybrid',
    description: 'This role is still a draft and is not on the career page.',
    requirements: 'Figma, design systems, user research.', internal: false, referral: false, status: 'draft',
  });
  await opening(companyId, {
    code: 'JOB005', title: 'HR business partner', department: 'People', location: 'Mumbai', workplace: 'office',
    description: 'Partner with managers on hiring, performance, and exits across Mumbai and Kochi.',
    requirements: '• HR generalist experience\n• Payroll coordination\n• Strong written communication\n• Comfortable with Indian labour basics',
    internal: false, referral: true, status: 'open',
  });
  await opening(companyId, {
    code: 'JOB006', title: 'Customer success specialist', department: 'Customer success', location: 'Pune', workplace: 'hybrid',
    description: 'Onboard customers, run health checks, and escalate product gaps.',
    requirements: '• CRM tools\n• Clear spoken English\n• One year of support or success work',
    internal: false, referral: false, status: 'open',
  });

  const job = await prisma.opening.findFirst({ where: { companyId, code: 'JOB002' } });
  const hrJob = await prisma.opening.findFirst({ where: { companyId, code: 'JOB005' } });
  const csJob = await prisma.opening.findFirst({ where: { companyId, code: 'JOB006' } });

  const strongResume =
    'Senior software engineer with 4 years building React and TypeScript product apps. GraphQL APIs, Jest tests, and release ownership with design and QA. Portfolio at https://example.com/dev.';
  const fairResume =
    'Developer with JavaScript and some React. Built internal tools for two years. Learning TypeScript. Based in Pune and open to hybrid.';
  const weakResume =
    'Sales executive looking for a change. Strong customer calls and CRM follow-ups. No product engineering background.';

  await application(companyId, job.id, {
    name: 'Kavya Nair', email: 'khanaftab499@gmail.com', source: 'internal', referrerId: ids['khanaftab499@gmail.com'],
    status: 'reviewing', jobTitle: job.title, jobCode: job.code, city: 'Bengaluru',
    resumeText: strongResume, skillsJson: JSON.stringify(['react', 'typescript', 'graphql', 'jest']),
    matchScore: 82, matchJson: JSON.stringify({ score: 82, reason: 'Strong overlap with React and TypeScript.', matched: ['react', 'typescript', 'graphql'], missing: ['portfolio'], components: [] }),
    parseStatus: 'ready', aiStatus: 'ready',
    aiAnalysisJson: JSON.stringify({
      summary: 'Strong technical fit for the Bengaluru software engineer role.',
      suitable: true, whySuitable: 'React, TypeScript, and GraphQL show up clearly in the resume.',
      whyNot: 'Portfolio link is a placeholder in demo data.', strengths: ['React', 'TypeScript', 'Release ownership'],
      gaps: ['Confirm years on GraphQL'], recommendation: 'interview', model: 'demo', at: '2026-12-13T08:00:00.000Z',
    }),
  });
  await application(companyId, job.id, {
    name: 'Dev Sharma', email: 'rahul@altamidsolutions.com', phone: '+91 98100 22222', source: 'referral',
    referrerId: ids['khanaftab05004@gmail.com'], status: 'new', jobTitle: job.title, jobCode: job.code, city: 'Pune',
    note: 'Rohan referred Dev from a previous team.',
    resumeText: fairResume, skillsJson: JSON.stringify(['javascript', 'react', 'typescript']),
    matchScore: 58, matchJson: JSON.stringify({ score: 58, reason: 'Partial overlap.', matched: ['react', 'javascript'], missing: ['graphql', 'typescript'], components: [] }),
    parseStatus: 'ready', aiStatus: 'skipped',
    aiAnalysisJson: JSON.stringify({ note: 'AI is turned off in Settings → AI.' }),
  });
  await application(companyId, job.id, {
    name: 'Leela Thomas', email: 'support@altamidsolutions.com', phone: '+91 98100 44444', source: 'website',
    status: 'interview', jobTitle: job.title, jobCode: job.code, city: 'Kochi',
    resumeText: strongResume, skillsJson: JSON.stringify(['react', 'typescript', 'nodejs']),
    matchScore: 74, matchJson: JSON.stringify({ score: 74, reason: 'Good match.', matched: ['react', 'typescript'], missing: ['graphql'], components: [] }),
    parseStatus: 'ready', aiStatus: 'pending',
  });
  await application(companyId, job.id, {
    name: 'Nila Joseph', email: 'priya@altamidsolutions.com', phone: '+91 98100 11111', source: 'website',
    status: 'hired', jobTitle: job.title, jobCode: job.code, city: 'Bengaluru',
    resumeText: strongResume, skillsJson: JSON.stringify(['react', 'typescript']),
    matchScore: 88, matchJson: JSON.stringify({ score: 88, reason: 'Hired demo candidate.', matched: ['react', 'typescript'], missing: [], components: [] }),
    parseStatus: 'ready', aiStatus: 'ready',
    aiAnalysisJson: JSON.stringify({ summary: 'Hired in demo seed.', suitable: true, recommendation: 'interview', strengths: ['React'], gaps: [], model: 'demo', at: '2026-11-01T10:00:00.000Z' }),
  });
  await application(companyId, job.id, {
    name: 'Old Candidate', email: 'admin@altamidsolutions.com', phone: '+91 97736 45783', source: 'website',
    status: 'rejected', jobTitle: job.title, jobCode: job.code, city: 'Mumbai', note: 'Role was not a match.',
    resumeText: weakResume, skillsJson: JSON.stringify(['crm', 'sales']),
    matchScore: 22, matchJson: JSON.stringify({ score: 22, reason: 'Low overlap with engineering JD.', matched: [], missing: ['react', 'typescript'], components: [] }),
    parseStatus: 'ready', aiStatus: 'ready',
    aiAnalysisJson: JSON.stringify({
      summary: 'Weak fit for software engineer.', suitable: false, whySuitable: '', whyNot: 'Background is sales, not product engineering.',
      strengths: ['Customer communication'], gaps: ['React', 'TypeScript'], recommendation: 'reject', model: 'demo', at: '2026-10-15T09:00:00.000Z',
    }),
  });
  await application(companyId, job.id, {
    name: 'File Only', email: 'file.only@example.com', phone: '+91 98100 55555', source: 'website',
    status: 'new', jobTitle: job.title, jobCode: job.code, city: 'Hyderabad',
    resumeText: '', skillsJson: '[]', matchScore: null, matchJson: '{}', parseStatus: 'failed',
    parseError: 'Save the resume as PDF or DOCX and try again.', aiStatus: 'idle',
  });
  await application(companyId, job.id, {
    name: 'Cooling Applicant', email: 'cooling@example.com', phone: '+91 98100 66666', source: 'website',
    status: 'cooling', jobTitle: job.title, jobCode: job.code, city: 'Chennai',
    coolingUntil: '2027-03-01', coolingNote: 'Demo cooling gap after a prior rejection.',
    resumeText: fairResume, skillsJson: JSON.stringify(['javascript']), matchScore: 40,
    matchJson: JSON.stringify({ score: 40, reason: 'Fair-to-low.', matched: ['javascript'], missing: ['react', 'typescript'], components: [] }),
    parseStatus: 'ready', aiStatus: 'idle',
  });

  if (hrJob) {
    await application(companyId, hrJob.id, {
      name: 'Sana Krishnan', email: 'sana.hr@example.com', phone: '+91 98100 77771', source: 'website',
      status: 'shortlisted', jobTitle: hrJob.title, jobCode: hrJob.code, city: 'Mumbai',
      resumeText: 'HR generalist with payroll coordination, exits desk, and written offers. Five years in India services firms.',
      skillsJson: JSON.stringify(['payroll', 'recruitment', 'exits', 'communication']),
      matchScore: 79, matchJson: JSON.stringify({ score: 79, reason: 'Strong HR overlap.', matched: ['payroll', 'hr'], missing: [], components: [] }),
      parseStatus: 'ready', aiStatus: 'skipped', aiAnalysisJson: JSON.stringify({ note: 'AI is not on this plan. Matching still works without it.' }),
    });
    await application(companyId, hrJob.id, {
      name: 'Ramesh Kulkarni', email: 'ramesh.ops@example.com', phone: '+91 98100 77772', source: 'referral',
      referrerId: ids['smtpemailforms@gmail.com'], status: 'new', jobTitle: hrJob.title, jobCode: hrJob.code, city: 'Pune',
      resumeText: 'Operations coordinator. Scheduling and vendors. No dedicated HR desk experience.',
      skillsJson: JSON.stringify(['operations', 'vendors']), matchScore: 35,
      matchJson: JSON.stringify({ score: 35, reason: 'Low HR overlap.', matched: [], missing: ['payroll', 'hr'], components: [] }),
      parseStatus: 'ready', aiStatus: 'idle',
    });
  }
  if (csJob) {
    await application(companyId, csJob.id, {
      name: 'Megha Rao', email: 'megha.cs@example.com', phone: '+91 98100 77773', source: 'website',
      status: 'new', jobTitle: csJob.title, jobCode: csJob.code, city: 'Pune',
      resumeText: 'Customer success specialist with CRM tools, onboarding calls, and clear spoken English. One year in SaaS support.',
      skillsJson: JSON.stringify(['crm', 'onboarding', 'english']), matchScore: 71,
      matchJson: JSON.stringify({ score: 71, reason: 'Good CS fit.', matched: ['crm', 'english'], missing: [], components: [] }),
      parseStatus: 'ready', aiStatus: 'idle',
    });
    await application(companyId, csJob.id, {
      name: 'Link Resume', email: 'link.resume@example.com', phone: '+91 98100 77774', source: 'website',
      status: 'new', jobTitle: csJob.title, jobCode: csJob.code, city: 'Nagpur',
      resumeUrl: 'https://example.com/resumes/link-resume.pdf',
      resumeText: '', skillsJson: '[]', matchScore: null, matchJson: '{}', parseStatus: 'empty', aiStatus: 'idle',
    });
  }

  const form = await prisma.jobForm.findFirst({ where: { companyId, slug: 'careers' } });
  if (form) {
    await application(companyId, null, {
      formId: form.id, name: 'Tara Iyer', email: 'info@altamidsolutions.com', phone: '+91 97736 45783',
      source: 'form', status: 'new', city: 'Chennai', jobTitle: '', jobCode: '',
      resumeText: 'General applicant from the careers form. Interested in People or Operations.',
      skillsJson: JSON.stringify(['administration']), matchScore: null, matchJson: '{}', parseStatus: 'ready', aiStatus: 'idle',
    });
  }
  const draft = await prisma.jobForm.findFirst({ where: { companyId, slug: 'campus-drive' } });
  if (!draft) {
    await prisma.jobForm.create({
      data: {
        companyId, name: 'Campus drive', slug: 'campus-drive', title: 'Campus drive', status: 'draft',
        intro: 'A draft form. It is not on the website until it is published.',
        fieldsJson: JSON.stringify([
          { key: 'name', label: 'Full name', type: 'text', required: true, locked: true, options: [] },
          { key: 'email', label: 'Email', type: 'email', required: true, locked: true, options: [] },
        ]),
      },
    });
  }
  let publishedForm = await prisma.jobForm.findFirst({ where: { companyId, slug: 'open-roles' } });
  if (!publishedForm) {
    publishedForm = await prisma.jobForm.create({
      data: {
        companyId, name: 'Open roles', slug: 'open-roles', title: 'Apply to Meridian', status: 'published',
        intro: 'Send your resume for open roles at Meridian People Solutions.',
        fieldsJson: JSON.stringify([
          { key: 'name', label: 'Full name', type: 'text', required: true, locked: true, map: 'name', options: [] },
          { key: 'email', label: 'Email', type: 'email', required: true, locked: true, map: 'email', options: [] },
          { key: 'phone', label: 'Mobile', type: 'tel', required: true, map: 'phone', options: [] },
          { key: 'city', label: 'City', type: 'text', required: false, map: 'city', options: [] },
          { key: 'resume', label: 'Resume', type: 'file', required: true, map: 'resume', accept: ['pdf', 'doc'], options: [] },
          { key: 'note', label: 'Cover note', type: 'textarea', required: false, map: 'note', options: [] },
        ]),
      },
    });
  }
  await application(companyId, job.id, {
    formId: publishedForm.id, name: 'Form Upload', email: 'form.upload@example.com', phone: '+91 98100 88881',
    source: 'form', status: 'new', city: 'Bengaluru', jobTitle: job.title, jobCode: job.code,
    resumeText: fairResume, skillsJson: JSON.stringify(['javascript', 'react']), matchScore: 55,
    matchJson: JSON.stringify({ score: 55, reason: 'Fair match from form upload.', matched: ['react'], missing: ['graphql'], components: [] }),
    parseStatus: 'ready', aiStatus: 'idle',
  });

  const agency = await prisma.vendor.findFirst({ where: { companyId, name: 'Horizon Talent' } });
  if (!agency) {
    await prisma.vendor.create({
      data: {
        companyId, name: 'Horizon Talent', contactName: 'Ritu Shah', email: 'ritu@horizontalent.example',
        phone: '+91 98100 90001', city: 'Mumbai', note: 'Demo recruiting agency.', hireThrough: true,
      },
    });
  }

  await help(companyId, 'How to punch in', 'Punch in from Home or Attendance. A day with an in and no out shows as a missed punch after the day ends.', true);
  await help(companyId, 'Draft: salary month notes', 'Payroll is not calculated in this build. This draft stays hidden from employees.', false);
  await handbook(companyId);
  await reader(companyId, 'Kochi gate', 'fingerprint', 'Kochi');
  await reader(companyId, 'Bengaluru turnstile', 'card', 'Bengaluru');
  await praise(companyId, ids);
  await dossier(companyId);
  await staffFile(companyId, { kind: 'doc:offer', title: 'Offer letter — Kavya Nair', audience: 'person', employeeId: ids['khanaftab499@gmail.com'], line: 'Sample offer letter for Kavya Nair. This file has no pay figures.' });
  await staffFile(companyId, { kind: 'doc:increment', title: 'Increment letter — Arjun Patel', audience: 'person', employeeId: ids['rehanmalik4511@gmail.com'], line: 'Sample increment letter for Arjun Patel. Pay figures stay with payroll and are not in this file.' });
  await staffFile(companyId, { kind: 'doc:appointment', title: 'Appointment letter — Meera Iyer', audience: 'person', employeeId: ids['smtpemailforms@gmail.com'], line: 'Sample appointment letter for Meera Iyer. This file has no pay figures.' });
  await staffFile(companyId, { kind: 'doc:holiday', title: 'Holiday list 2026', audience: 'all', line: 'Meridian People Solutions holiday list for 2026. The dates also appear on the attendance calendar.' });
  await staffFile(companyId, { kind: 'doc:circular', title: 'Office circular — November', audience: 'all', line: `November office circular for everyone at ${COMPANY_NAME}. Contact: ${COMPANY_EMAIL}.` });
  await staffFile(companyId, { kind: 'doc:policy', title: 'Engineering leave policy', audience: 'department', departmentId: department.Engineering, line: 'Leave policy shared with the Engineering department only.' });
  await staffFile(companyId, { kind: 'doc:circular', title: 'Bengaluru workplace note', audience: 'location', locationId: location.Bengaluru, line: 'Workplace note for people based in Bengaluru.' });
  await staffFile(companyId, { kind: 'doc:handbook', title: 'People team handbook', audience: 'department', departmentId: department.People, line: `Meridian People Solutions handbook for the People department. Registered office: ${COMPANY_ADDRESS}.` });
  await samplePay(companyId, ids['khanaftab499@gmail.com'], {
    basic: 480000, hra: 192000, special: 96000, employerPf: 57600,
    monthBasic: 40000, monthHra: 16000, monthSpecial: 8000, pf: 4800, tax: 200,
    draft: true,
  });
  await samplePay(companyId, ids['rehanmalik4511@gmail.com'], {
    basic: 420000, hra: 168000, special: 72000, employerPf: 50400,
    monthBasic: 35000, monthHra: 14000, monthSpecial: 6000, pf: 4200, tax: 200,
    draft: false,
  });
  await samplePay(companyId, ids['fitnessplusbody@gmail.com'], {
    basic: 300000, hra: 120000, special: 60000, employerPf: 36000,
    monthBasic: 25000, monthHra: 10000, monthSpecial: 5000, pf: 3000, tax: 200,
    draft: false,
  });
  await samplePay(companyId, ids['cs.one@meridianpeople.in'], {
    basic: 288000, hra: 115200, special: 57600, employerPf: 34560,
    monthBasic: 24000, monthHra: 9600, monthSpecial: 4800, pf: 2880, tax: 200,
    draft: false,
  });
  await samplePay(companyId, ids['it.desk@meridianpeople.in'], {
    basic: 360000, hra: 144000, special: 72000, employerPf: 43200,
    monthBasic: 30000, monthHra: 12000, monthSpecial: 6000, pf: 3600, tax: 200,
    draft: true,
  });

  // Extra leave / attendance for new role accounts
  for (const [email, code, startsOn, endsOn, days, portion, status, reason] of [
    ['teamlead.cs@meridianpeople.in', 'CL', '2026-12-18', '2026-12-18', 1, 'full', 'pending', 'Personal work.'],
    ['it.desk@meridianpeople.in', 'SL', '2026-11-28', '2026-11-28', 1, 'full', 'approved', 'Fever.'],
    ['cs.one@meridianpeople.in', 'CL', '2026-12-05', '2026-12-05', 1, 'half', 'pending', 'Bank work.'],
    ['ops.manager@meridianpeople.in', 'EL', '2026-12-22', '2026-12-24', 3, 'full', 'pending', 'Year-end travel.'],
    ['recruiter@meridianpeople.in', 'CL', '2026-11-14', '2026-11-14', 1, 'full', 'approved', 'Campus drive travel.'],
  ]) {
    if (!ids[email] || !types[code]) continue;
    const found = await prisma.leaveRequest.findFirst({ where: { employeeId: ids[email], leaveTypeId: types[code], startsOn } });
    const data = {
      endsOn, days, portion, reason, status, reviewNote: '',
      reviewerId: status === 'pending' ? '' : owner.id,
      decidedAt: status === 'pending' ? null : at('2026-11-20', '10:00'),
    };
    if (found) await prisma.leaveRequest.update({ where: { id: found.id }, data });
    else await prisma.leaveRequest.create({ data: { companyId, employeeId: ids[email], leaveTypeId: types[code], startsOn, ...data } });
  }
  for (const email of ['teamlead.cs@meridianpeople.in', 'it.desk@meridianpeople.in', 'cs.one@meridianpeople.in', 'ops.manager@meridianpeople.in', 'eng.four@meridianpeople.in']) {
    if (!ids[email]) continue;
    await pair(companyId, ids[email], '2026-12-10', 'web', '');
    await pair(companyId, ids[email], '2026-12-11', 'web', '');
    await onePunch(companyId, ids[email], '2026-12-12', 'in', 'web', '');
  }

  // Assets: stock, issued, returned
  await asset(companyId, {
    tag: 'LAP-1001', name: 'MacBook Air M2', kind: 'laptop', status: 'issued', condition: 'good',
    employeeId: ids['khanaftab499@gmail.com'], issuedOn: '2025-02-01', brand: 'Apple', model: 'Air M2',
    serialNo: 'DEMO-MBA-1001', purchasedOn: '2025-01-20', costPaise: 9500000, vendor: 'Apple reseller',
  });
  await asset(companyId, {
    tag: 'LAP-1002', name: 'ThinkPad E14', kind: 'laptop', status: 'stock', condition: 'good',
    brand: 'Lenovo', model: 'E14', serialNo: 'DEMO-TP-1002', purchasedOn: '2026-08-01', costPaise: 6200000, vendor: 'IT Depot',
  });
  await asset(companyId, {
    tag: 'PHN-2001', name: 'Work phone', kind: 'phone', status: 'issued', condition: 'fair',
    employeeId: ids['fitnessplusbody@gmail.com'], issuedOn: '2026-03-01', brand: 'Samsung', model: 'A35',
    serialNo: 'DEMO-PH-2001', purchasedOn: '2026-02-20', costPaise: 1800000, vendor: 'Mobile Hub',
  });
  await asset(companyId, {
    tag: 'ID-3001', name: 'Access card', kind: 'id-card', status: 'returned', condition: 'good',
    employeeId: ids['aftabalamkhanofficial@gmail.com'], issuedOn: '2022-03-01', returnedOn: '2026-08-31',
    note: 'Returned on exit.',
  });

  // Exit desk samples
  if (ids['exited.ops@meridianpeople.in']) {
    const exitDone = await prisma.exitRequest.findFirst({ where: { companyId, employeeId: ids['exited.ops@meridianpeople.in'] } });
    if (!exitDone) {
      await prisma.exitRequest.create({
        data: {
          companyId, employeeId: ids['exited.ops@meridianpeople.in'], lastDay: '2026-09-30',
          reason: 'Relocation', status: 'closed', note: 'Demo completed exit.', initiatedBy: 'hr',
          originalLastDay: '2026-09-30', decidedBy: owner.id, closedAt: at('2026-09-30', '17:00'),
          checklistJson: JSON.stringify([{ key: 'assets', label: 'Assets returned', done: true }, { key: 'access', label: 'Access revoked', done: true }]),
        },
      });
    }
  }
  if (ids['rehanmalik4511+kabir@gmail.com']) {
    const exitPending = await prisma.exitRequest.findFirst({ where: { companyId, employeeId: ids['rehanmalik4511+kabir@gmail.com'] } });
    if (!exitPending) {
      await prisma.exitRequest.create({
        data: {
          companyId, employeeId: ids['rehanmalik4511+kabir@gmail.com'], lastDay: '2027-01-31',
          reason: 'Personal', status: 'pending', note: 'Demo resignation waiting on manager.', initiatedBy: 'self',
          originalLastDay: '2027-01-31',
        },
      });
    }
  }

  // Engagement survey
  let survey = await prisma.survey.findFirst({ where: { companyId, title: 'Pulse — December' } });
  if (!survey) {
    survey = await prisma.survey.create({
      data: {
        companyId, title: 'Pulse — December', intro: 'A short anonymous pulse for the demo.',
        anonymous: true, status: 'open', closesOn: '2026-12-31', createdBy: owner.id,
        questionsJson: JSON.stringify([
          { key: 'q1', label: 'How clear is your work this week?', type: 'scale', min: 1, max: 5 },
          { key: 'q2', label: 'One thing we should improve', type: 'text' },
        ]),
        audienceJson: JSON.stringify({ all: true }),
      },
    });
  }

  const counts = {
    people: await prisma.employee.count({ where: { companyId } }),
    leave: await prisma.leaveRequest.count({ where: { companyId } }),
    punches: await prisma.punch.count({ where: { companyId } }),
    requests: await prisma.attendanceRequest.count({ where: { companyId } }),
    holidays: await prisma.holiday.count({ where: { companyId } }),
    jobs: await prisma.opening.count({ where: { companyId } }),
    applications: await prisma.jobApplication.count({ where: { companyId } }),
    assets: await prisma.asset.count({ where: { companyId } }),
    exits: await prisma.exitRequest.count({ where: { companyId } }),
    surveys: await prisma.survey.count({ where: { companyId } }),
  };
  console.log(JSON.stringify(counts));
  console.log('');
  console.log('Meridian demo seed complete.');
  console.log(`Company: ${COMPANY_NAME}`);
  console.log(`Sign in (owner): ${OWNER_EMAIL}`);
  console.log(`Password (all demo users): ${PASSWORD}`);
  console.log('Also try: founder@ / vp.eng@ / director.ops@ / teamlead.cs@ / it.desk@ / admin.office@ / facilities@ / payroll.two@ / accounts.two@ meridianpeople.in');
}

async function asset(companyId, input) {
  const found = await prisma.asset.findFirst({ where: { companyId, tag: input.tag } });
  const data = {
    name: input.name,
    kind: input.kind || 'laptop',
    status: input.status || 'stock',
    condition: input.condition || 'good',
    employeeId: input.employeeId || null,
    issuedOn: input.issuedOn || '',
    returnedOn: input.returnedOn || '',
    note: input.note || '',
    brand: input.brand || '',
    model: input.model || '',
    serialNo: input.serialNo || '',
    purchasedOn: input.purchasedOn || '',
    costPaise: input.costPaise || 0,
    vendor: input.vendor || '',
  };
  if (found) await prisma.asset.update({ where: { id: found.id }, data });
  else await prisma.asset.create({ data: { companyId, tag: input.tag, ...data } });
}

async function named(model, companyId, rows) {
  const map = {};
  for (const [name, extra] of rows) {
    const found = await model.findFirst({ where: { companyId, name } });
    const row = found || await model.create({ data: { companyId, name, ...extra } });
    map[name] = row.id;
  }
  return map;
}

async function onePunch(companyId, employeeId, day, kind, source, note) {
  const start = at(day, '00:00');
  const end = at(day, '23:59');
  const found = await prisma.punch.findFirst({ where: { employeeId, kind, punchedAt: { gte: start, lte: end } } });
  if (found) return;
  await prisma.punch.create({ data: { companyId, employeeId, kind, source, note, punchedAt: at(day, kind === 'in' ? '09:30' : '18:30') } });
}

async function pair(companyId, employeeId, day, source, note) {
  await onePunch(companyId, employeeId, day, 'in', source, note);
  await onePunch(companyId, employeeId, day, 'out', source, note);
}

async function opening(companyId, input) {
  const found = await prisma.opening.findFirst({ where: { companyId, code: input.code } });
  const data = { ...input, employment: 'full-time', seats: input.status === 'open' ? 2 : 1, salaryNote: '', portalsJson: '[]' };
  if (found) await prisma.opening.update({ where: { id: found.id }, data });
  else await prisma.opening.create({ data: { companyId, ...data } });
}

async function application(companyId, openingId, input) {
  const found = await prisma.jobApplication.findFirst({
    where: input.referrerId
      ? { companyId, source: input.source, jobCode: input.jobCode || '', referrerId: input.referrerId }
      : { companyId, source: input.source, jobCode: input.jobCode || '', name: input.name },
  });
  const data = {
    openingId,
    phone: '+91 96640 45004',
    resumeUrl: '',
    referrerId: '',
    note: '',
    answersJson: '{}',
    filesJson: '[]',
    trackingJson: '{}',
    resumeText: '',
    skillsJson: '[]',
    matchScore: null,
    matchJson: '{}',
    parseStatus: 'empty',
    parseError: '',
    aiAnalysisJson: '{}',
    aiStatus: 'idle',
    coolingUntil: '',
    coolingNote: '',
    ...input,
  };
  if (found) await prisma.jobApplication.update({ where: { id: found.id }, data });
  else await prisma.jobApplication.create({ data: { companyId, ...data } });
}

async function help(companyId, title, body, published) {
  const found = await prisma.libraryDoc.findFirst({ where: { companyId, kind: 'help', title } });
  if (found) await prisma.libraryDoc.update({ where: { id: found.id }, data: { body, published } });
  else await prisma.libraryDoc.create({ data: { companyId, kind: 'help', title, body, published, version: '1' } });
}

function rupeeLines(rows) {
  return JSON.stringify(rows.map(([side, name, rupees]) => ({ side, name, paise: Math.round(rupees * 100) })));
}

async function samplePay(companyId, employeeId, figures) {
  if (!employeeId) return;
  const structure = await prisma.payStructure.findFirst({ where: { companyId, employeeId, effectiveFrom: '2026-04-01' } });
  const structureLines = rupeeLines([
    ['earning', 'Basic', figures.basic],
    ['earning', 'House rent allowance', figures.hra],
    ['earning', 'Special allowance', figures.special],
    ['employer', 'Provident fund (employer)', figures.employerPf],
  ]);
  if (!structure) {
    await prisma.payStructure.create({
      data: { companyId, employeeId, effectiveFrom: '2026-04-01', published: true, linesJson: structureLines },
    });
  }
  const monthLines = rupeeLines([
    ['earning', 'Basic', figures.monthBasic],
    ['earning', 'House rent allowance', figures.monthHra],
    ['earning', 'Special allowance', figures.monthSpecial],
    ['deduction', 'Provident fund', figures.pf],
    ['deduction', 'Professional tax', figures.tax],
  ]);
  for (const month of ['2026-09', '2026-10']) {
    const found = await prisma.paySlip.findFirst({ where: { companyId, employeeId, month } });
    if (found) continue;
    await prisma.paySlip.create({
      data: {
        companyId, employeeId, month, published: true, linesJson: monthLines,
        note: 'Sample figures for testing. PF, ESI, and income tax are not calculated.',
      },
    });
  }
  if (figures.draft) {
    const found = await prisma.paySlip.findFirst({ where: { companyId, employeeId, month: '2026-11' } });
    if (!found) {
      await prisma.paySlip.create({
        data: { companyId, employeeId, month: '2026-11', published: false, linesJson: monthLines, note: 'Draft. The employee cannot see this until payroll publishes it.' },
      });
    }
  }
  const form = await prisma.taxForm.findFirst({ where: { companyId, employeeId, year: '2025-26' } });
  if (!form) {
    const row = await prisma.taxForm.create({
      data: { companyId, employeeId, year: '2025-26', fileName: 'form16.pdf', published: true },
    });
    const dir = join(process.cwd(), 'storage', 'pay', companyId);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, row.id + '.pdf'), letterPdf('Sample Form 16 for financial year 2025-26. This file is not a tax computation.'));
  }
}

async function staffFile(companyId, input) {
  const found = await prisma.libraryDoc.findFirst({ where: { companyId, kind: input.kind, title: input.title } });
  if (found) return;
  const row = await prisma.libraryDoc.create({
    data: {
      companyId,
      kind: input.kind,
      title: input.title,
      version: '1',
      fileName: 'document.pdf',
      published: true,
      body: '',
      audience: input.audience,
      employeeId: input.employeeId || '',
      departmentId: input.departmentId || '',
      locationId: input.locationId || '',
    },
  });
  const dir = join(process.cwd(), 'storage', 'library', companyId);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, row.id + '.pdf'), letterPdf(input.line));
}

function letterPdf(line) {
  const stream = `BT /F1 14 Tf 72 720 Td (${line.replace(/[()\\\\]/g, '')}) Tj ET`;
  const objects = [
    '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj',
    '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj',
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj',
    `4 0 obj<</Length ${stream.length}>>stream\n${stream}\nendstream endobj`,
    '5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj',
  ];
  let body = '%PDF-1.4\n';
  const offsets = [0];
  for (const object of objects) {
    offsets.push(body.length);
    body += object + '\n';
  }
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let index = 1; index <= objects.length; index += 1) body += `${String(offsets[index]).padStart(10, '0')} 00000 n \n`;
  body += `trailer<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${xref}\n%%EOF`;
  return Buffer.from(body);
}

async function dossier(companyId) {
  const rows = {
    EMP005: { maritalStatus: 'Single', nationality: 'Indian', bloodGroup: 'O+', emergencyName: 'Sample contact', emergencyPhone: '+91 96640 45004', confirmedOn: '2025-07-15', address: 'Sample lane, Bengaluru' },
    EMP006: { maritalStatus: 'Single', nationality: 'Indian', bloodGroup: 'B+', emergencyName: 'Sample contact', emergencyPhone: '+91 97736 45783', confirmedOn: '2026-02-04', address: 'Sample lane, Kochi' },
    EMP003: { maritalStatus: 'Married', nationality: 'Indian', bloodGroup: 'A+', emergencyName: 'Sample contact', emergencyPhone: COMPANY_PHONE, confirmedOn: '2024-10-01', address: COMPANY_ADDRESS },
    EMP004: { maritalStatus: 'Married', nationality: 'Indian', bloodGroup: 'O+', emergencyName: 'Sample contact', emergencyPhone: '+91 96640 45004', confirmedOn: '2024-05-13', address: 'Sample lane, Bengaluru' },
  };
  for (const [code, data] of Object.entries(rows)) {
    const person = await prisma.employee.findFirst({ where: { companyId, code } });
    if (!person || person.address) continue;
    await prisma.employee.update({ where: { id: person.id }, data });
  }
}

async function praise(companyId, ids) {
  const rows = [
    ['khanaftab499@gmail.com', 'rehanmalik4511+nikhil@gmail.com', 'star', 'Shipped the November fix.'],
    ['khanaftab05004@gmail.com', 'khanaftab499@gmail.com', 'team', 'Steady through the release.'],
    ['rehanmalik4511@gmail.com', 'khanaftab499@gmail.com', 'thanks', 'Covered the review at short notice.'],
    ['smtpemailforms@gmail.com', 'khanaftab05004@gmail.com', 'extra', 'Kept the Bengaluru plan on track.'],
    ['neha@altamidsolutions.com', 'altafhusainkhan35+leela@gmail.com', 'solver', 'Closed the month without a chase.'],
    ['fitnessplusbody@gmail.com', 'haymurcreations+tara@gmail.com', 'team', 'Brought the Kochi visit in calmly.'],
  ];
  for (const [fromEmail, toEmail, badge, note] of rows) {
    if (!ids[fromEmail] || !ids[toEmail]) continue;
    const found = await prisma.recognition.findFirst({ where: { companyId, note } });
    if (found) continue;
    await prisma.recognition.create({ data: { companyId, fromId: ids[fromEmail], toId: ids[toEmail], badge, note } });
  }
}

async function reader(companyId, name, kind, location) {
  const found = await prisma.attendanceDevice.findFirst({ where: { companyId, name } });
  if (found) return;
  const token = randomBytes(24).toString('base64url');
  await prisma.attendanceDevice.create({ data: { companyId, name, kind, location, token, active: true } });
}

async function handbook(companyId) {
  const title = 'Meridian People Solutions handbook';
  const found = await prisma.libraryDoc.findFirst({ where: { companyId, kind: 'handbook', title } });
  if (found) return;
  const row = await prisma.libraryDoc.create({
    data: { companyId, kind: 'handbook', title, version: '1.0', fileName: 'handbook.pdf', published: true, body: '' },
  });
  const dir = join(process.cwd(), 'storage', 'library', companyId);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, row.id + '.pdf'), handbookPdf());
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
}).finally(() => prisma.$disconnect());
