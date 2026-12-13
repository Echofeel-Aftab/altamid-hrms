import { extractSkills } from './applicant.service';
import { ApplicantService } from './applicant.service';
import { extractResumeText } from './resume-parse';
import { ResumeMatchService } from './resume-match.service';

describe('resume parse and skills', () => {
  it('extracts frequent skills from resume text', () => {
    const text = 'Senior engineer with React React React Node Node TypeScript TypeScript GraphQL payroll HRMS experience.';
    const skills = extractSkills(text, 10);
    expect(skills).toContain('react');
    expect(skills).toContain('typescript');
    expect(skills.length).toBeGreaterThan(0);
  });

  it('scores a resume against JD without paste-only path', () => {
    const service = new ApplicantService({} as never, {} as never);
    const match = service.score(
      {
        title: 'React Developer',
        description: 'Build React applications with TypeScript.',
        requirements: '• React\n• TypeScript\n• 3 years experience',
        location: 'Pune',
        workplace: 'office',
      },
      {
        city: 'Pune',
        resumeText: 'I am a React and TypeScript developer with 4 years of experience building web apps.',
        answersJson: '{}',
      },
      '',
    );
    expect(match.score).not.toBeNull();
    expect((match.score || 0) >= 45).toBe(true);
    expect(match.matched.map((word) => word.toLowerCase())).toEqual(expect.arrayContaining(['react', 'typescript']));
  });

  it('rejects legacy .doc magic with a clear message', async () => {
    const bytes = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0x00, 0x00]);
    const result = await extractResumeText(bytes, 'doc');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error.toLowerCase()).toContain('docx');
  });

  it('skips tiny non-pdf buffers', async () => {
    const result = await extractResumeText(Buffer.from('hello world'), 'txt');
    expect(result.ok).toBe(false);
  });

  it('marks AI review skipped when company AI is disabled', async () => {
    const updates: Array<Record<string, unknown>> = [];
    const prisma = {
      jobApplication: {
        findFirst: async () => ({
          id: 'app1',
          companyId: 'co1',
          resumeText: 'React developer with TypeScript.',
          answersJson: '{}',
          opening: {
            title: 'React Developer',
            code: 'R1',
            description: 'Build apps',
            requirements: 'React',
            location: 'Pune',
            workplace: 'office',
          },
        }),
        update: async ({ data }: { data: Record<string, unknown> }) => {
          updates.push(data);
          return data;
        },
      },
    };
    const applicants = {
      score: () => ({ score: 70, matched: ['react'], missing: [], components: [], points: [], reason: '', terms: [] }),
      event: async () => undefined,
    };
    const settings = {
      aiConfig: async () => ({ enabled: false, accounts: [] }),
    };
    const licence = { isEntitled: async () => true };
    const service = new ResumeMatchService(
      prisma as never,
      applicants as never,
      settings as never,
      licence as never,
      undefined,
    );
    const result = await service.aiReview({ companyId: 'co1', name: 'HR' } as never, 'app1');
    expect(result.ok).toBe(false);
    expect(result.aiStatus).toBe('skipped');
    expect(String(result.message).toLowerCase()).toContain('settings');
    expect(updates.some((row) => row.aiStatus === 'skipped')).toBe(true);
  });
});
