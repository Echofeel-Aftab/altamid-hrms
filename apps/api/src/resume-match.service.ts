import { existsSync, readFileSync } from 'fs';
import { join } from 'path';
import { Injectable, Logger, Optional } from '@nestjs/common';
import { Opening } from '@prisma/client';
import { AiService } from './ai.service';
import { ApplicantService, readSkillsJson } from './applicant.service';
import { fail } from './http';
import { LicenceService } from './licence.service';
import { PrismaService } from './prisma.service';
import { extractResumeText, RESUME_TEXT_MAX } from './resume-parse';
import { SessionUser } from './session';
import { SettingsService } from './settings.service';
import { accountReady } from './ai.types';

interface StoredFile { id: string; field: string; name: string; type: string; size: number; ext: string }

@Injectable()
export class ResumeMatchService {
  private readonly log = new Logger(ResumeMatchService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly applicants: ApplicantService,
    private readonly settings: SettingsService,
    private readonly licence: LicenceService,
    @Optional() private readonly ai?: AiService,
  ) {}

  fileDir(companyId: string, applicationId: string): string {
    return join(process.cwd(), 'storage', 'applications', companyId.replace(/[^\w-]/g, ''), applicationId.replace(/[^\w-]/g, ''));
  }

  readFiles(raw: string): StoredFile[] {
    try {
      const parsed = JSON.parse(raw || '[]') as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed.filter((item): item is StoredFile => Boolean(item && typeof item === 'object' && (item as StoredFile).id));
    } catch {
      return [];
    }
  }

  pickResumeFile(files: StoredFile[], formFieldsJson = ''): StoredFile | null {
    let resumeKeys = new Set<string>(['resume']);
    try {
      const fields = JSON.parse(formFieldsJson || '[]') as Array<{ key?: string; map?: string; type?: string }>;
      if (Array.isArray(fields)) {
        for (const field of fields) {
          if (field.type === 'file' && (field.map === 'resume' || field.key === 'resume') && field.key) resumeKeys.add(field.key);
        }
      }
    } catch {
      /* ignore */
    }
    const preferred = files.find((file) => resumeKeys.has(file.field) && ['pdf', 'docx', 'doc'].includes(file.ext));
    if (preferred) return preferred;
    return files.find((file) => ['pdf', 'docx'].includes(file.ext)) || files.find((file) => file.ext === 'doc') || null;
  }

  /** Parse uploaded resume, store text/skills/score. Optionally queue AI when configured. */
  async ingest(companyId: string, applicationId: string, options: { runAi?: boolean; by?: string } = {}): Promise<void> {
    const row = await this.prisma.jobApplication.findFirst({
      where: { id: applicationId, companyId },
      include: { opening: true, form: { select: { fieldsJson: true } } },
    });
    if (!row) return;
    const files = this.readFiles(row.filesJson);
    const file = this.pickResumeFile(files, row.form?.fieldsJson || '');
    if (!file) {
      if (row.resumeText.trim()) {
        await this.persistFromText(row, row.resumeText, row.opening, { by: options.by, source: 'text' });
        if (options.runAi !== false) void this.maybeAi(companyId, applicationId);
      } else {
        await this.prisma.jobApplication.update({
          where: { id: row.id },
          data: { parseStatus: 'empty', parseError: '', matchScore: null, matchJson: '{}', skillsJson: '[]' },
        });
      }
      return;
    }
    const path = join(this.fileDir(companyId, row.id), file.id + '.' + file.ext);
    if (!existsSync(path)) {
      await this.prisma.jobApplication.update({
        where: { id: row.id },
        data: { parseStatus: 'failed', parseError: 'The resume file is missing on the server.' },
      });
      return;
    }
    await this.prisma.jobApplication.update({ where: { id: row.id }, data: { parseStatus: 'pending', parseError: '' } });
    const bytes = readFileSync(path);
    const parsed = await extractResumeText(bytes, file.ext);
    if (!parsed.ok) {
      await this.prisma.jobApplication.update({
        where: { id: row.id },
        data: { parseStatus: 'failed', parseError: parsed.error },
      });
      await this.applicants.event(companyId, row.id, 'parsed', 'Could not read resume: ' + parsed.error, options.by || '');
      return;
    }
    await this.persistFromText(row, parsed.text, row.opening, { by: options.by, source: parsed.source });
    if (options.runAi !== false) void this.maybeAi(companyId, applicationId);
  }

  /** When HR pastes or edits resume text. */
  async applyText(companyId: string, applicationId: string, resumeText: string, by = ''): Promise<void> {
    const row = await this.prisma.jobApplication.findFirst({
      where: { id: applicationId, companyId },
      include: { opening: true },
    });
    if (!row) fail(404, 'That application was not found.');
    const cleaned = String(resumeText || '').replace(/\u0000/g, '').trim().slice(0, RESUME_TEXT_MAX);
    await this.persistFromText(row, cleaned, row.opening, { by, source: 'paste', clearAi: true });
  }

  /** Lazy backfill when HR opens an application that still needs parsing. */
  async ensureParsed(companyId: string, applicationId: string): Promise<void> {
    const row = await this.prisma.jobApplication.findFirst({
      where: { id: applicationId, companyId },
      select: { id: true, resumeText: true, filesJson: true, parseStatus: true },
    });
    if (!row) return;
    const files = this.readFiles(row.filesJson);
    const needs =
      (!row.resumeText.trim() && files.length > 0 && row.parseStatus !== 'ready') ||
      (files.length > 0 && (row.parseStatus === 'empty' || row.parseStatus === 'pending' || row.parseStatus === 'failed') && !row.resumeText.trim());
    if (!needs && row.resumeText.trim() && row.parseStatus === 'empty') {
      // Text exists (e.g. old paste) but never scored into new columns.
      await this.ingest(companyId, applicationId, { runAi: false });
      return;
    }
    if (needs) await this.ingest(companyId, applicationId, { runAi: true });
  }

  async aiReview(session: SessionUser, applicationId: string): Promise<{ ok: boolean; message: string; aiStatus: string }> {
    return this.runAi(session.companyId, applicationId, session.name);
  }

  private async maybeAi(companyId: string, applicationId: string): Promise<void> {
    const ready = await this.aiReady(companyId);
    if (!ready.ok) {
      await this.prisma.jobApplication.update({
        where: { id: applicationId },
        data: { aiStatus: 'skipped', aiAnalysisJson: JSON.stringify({ note: ready.message }) },
      }).catch(() => undefined);
      return;
    }
    const row = await this.prisma.jobApplication.findFirst({
      where: { id: applicationId, companyId },
      select: { openingId: true, resumeText: true },
    });
    if (!row?.openingId || !row.resumeText.trim() || !this.ai) return;
    try {
      await this.runAi(companyId, applicationId, '');
    } catch (error) {
      this.log.warn(`AI review for ${applicationId}: ${error instanceof Error ? error.message : error}`);
    }
  }

  private async runAi(companyId: string, applicationId: string, by: string): Promise<{ ok: boolean; message: string; aiStatus: string }> {
    const row = await this.prisma.jobApplication.findFirst({
      where: { id: applicationId, companyId },
      include: { opening: true },
    });
    if (!row) fail(404, 'That application was not found.');
    if (!row.resumeText.trim()) fail(400, 'Read or paste the resume text before asking AI to review.');
    if (!row.opening) fail(400, 'Tie this application to a job opening before AI review.');
    const ready = await this.aiReady(companyId);
    if (!ready.ok) {
      await this.prisma.jobApplication.update({
        where: { id: row.id },
        data: { aiStatus: 'skipped', aiAnalysisJson: JSON.stringify({ note: ready.message }) },
      });
      return { ok: false, message: ready.message, aiStatus: 'skipped' };
    }
    await this.prisma.jobApplication.update({ where: { id: row.id }, data: { aiStatus: 'pending' } });
    try {
      const message = this.coverNote(row.answersJson);
      const match = this.applicants.score(row.opening, row, message);
      const analysis = await this.ai!.analyzeHiringMatch(companyId, {
        jobTitle: row.opening.title,
        jobCode: row.opening.code,
        description: row.opening.description,
        requirements: row.opening.requirements,
        resumeText: row.resumeText,
        matchScore: match.score,
        matched: match.matched,
        missing: match.missing,
        components: match.components,
      });
      if (!analysis.ok) {
        await this.prisma.jobApplication.update({
          where: { id: row.id },
          data: { aiStatus: 'failed', aiAnalysisJson: JSON.stringify({ error: analysis.message }) },
        });
        await this.applicants.event(companyId, row.id, 'ai', 'AI review failed: ' + analysis.message, by);
        return { ok: false, message: analysis.message, aiStatus: 'failed' };
      }
      await this.prisma.jobApplication.update({
        where: { id: row.id },
        data: { aiStatus: 'ready', aiAnalysisJson: JSON.stringify(analysis.data) },
      });
      await this.applicants.event(companyId, row.id, 'ai', 'AI suitability review saved', by);
      return { ok: true, message: 'AI review ready.', aiStatus: 'ready' };
    } catch (error) {
      const message = error instanceof Error ? error.message : 'AI review failed.';
      await this.prisma.jobApplication.update({
        where: { id: row.id },
        data: { aiStatus: 'failed', aiAnalysisJson: JSON.stringify({ error: message.slice(0, 200) }) },
      });
      return { ok: false, message, aiStatus: 'failed' };
    }
  }

  private async aiReady(companyId: string): Promise<{ ok: boolean; message: string }> {
    if (!(await this.licence.isEntitled(companyId, 'ai'))) {
      return { ok: false, message: 'AI is not on this plan. Matching still works without it.' };
    }
    const cfg = await this.settings.aiConfig(companyId);
    if (!cfg.enabled) return { ok: false, message: 'AI is turned off in Settings → AI.' };
    if (!cfg.accounts.some(accountReady)) return { ok: false, message: 'Add an AI provider key under Settings → AI.' };
    if (!this.ai) return { ok: false, message: 'AI service is not available.' };
    return { ok: true, message: '' };
  }

  private async persistFromText(
    row: { id: string; companyId: string; city: string; answersJson: string; resumeText: string },
    resumeText: string,
    opening: Opening | null,
    meta: { by?: string; source: string; clearAi?: boolean },
  ): Promise<void> {
    const message = this.coverNote(row.answersJson);
    const application = { city: row.city, resumeText, answersJson: row.answersJson };
    const scored = this.applicants.scoreFields(opening, application, message);
    const data: Record<string, unknown> = {
      resumeText,
      skillsJson: scored.skillsJson,
      matchScore: scored.matchScore,
      matchJson: scored.matchJson,
      parseStatus: resumeText ? 'ready' : 'empty',
      parseError: '',
    };
    if (meta.clearAi) {
      data.aiStatus = 'idle';
      data.aiAnalysisJson = '{}';
    }
    await this.prisma.jobApplication.update({ where: { id: row.id }, data });
    const detail =
      (resumeText ? 'Resume text ready (' + resumeText.length.toLocaleString('en-IN') + ' characters via ' + meta.source + ')' : 'Resume text cleared') +
      (scored.matchScore !== null ? '; match ' + scored.matchScore + '%' : '');
    await this.applicants.event(row.companyId, row.id, 'parsed', detail, meta.by || '');
    if (scored.skills.length) {
      await this.applicants.event(row.companyId, row.id, 'skills', 'Key skills: ' + scored.skills.slice(0, 12).join(', '), meta.by || '');
    }
  }

  private coverNote(answersJson: string): string {
    try {
      const parsed = JSON.parse(answersJson || '{}') as Record<string, unknown>;
      const note = String(parsed.note || parsed.message || parsed.cover || '').trim();
      return note.slice(0, 4000);
    } catch {
      return '';
    }
  }

  skillsOf(raw: string): string[] {
    return readSkillsJson(raw);
  }

  matchOf(raw: string, fallback: ReturnType<ApplicantService['score']>) {
    try {
      const parsed = JSON.parse(raw || '{}') as Record<string, unknown>;
      if (parsed && typeof parsed === 'object' && ('score' in parsed || 'components' in parsed)) {
        return {
          score: typeof parsed.score === 'number' ? parsed.score : parsed.score === null ? null : fallback.score,
          reason: String(parsed.reason || fallback.reason || ''),
          components: Array.isArray(parsed.components) ? parsed.components : fallback.components,
          points: Array.isArray(parsed.points) ? parsed.points : fallback.points,
          matched: Array.isArray(parsed.matched) ? parsed.matched.map(String) : fallback.matched,
          missing: Array.isArray(parsed.missing) ? parsed.missing.map(String) : fallback.missing,
          terms: Array.isArray(parsed.matched) ? parsed.matched.map(String) : fallback.terms,
        };
      }
    } catch {
      /* fall through */
    }
    return fallback;
  }

  analysisOf(raw: string): Record<string, unknown> | null {
    try {
      const parsed = JSON.parse(raw || '{}') as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object') return null;
      if (parsed.summary || parsed.suitable !== undefined || parsed.error || parsed.note) return parsed;
      return null;
    } catch {
      return null;
    }
  }
}
