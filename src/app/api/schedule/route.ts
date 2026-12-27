import { NextRequest, NextResponse } from 'next/server';
import { getScheduleWithMeta, getSection, getScheduleForFacultyWithMeta } from '@/lib/schedule';
import { splitSectionAndSubSection } from '@/data/sections';
import {
  DEFAULT_BASE_VERSION_ID,
  DEFAULT_TARGET_VERSION_ID,
  normalizeVersionId,
} from '@/data/version-catalog';

export async function GET(request: NextRequest) {
  const url = new URL(request.url);

  const baseVersionId = normalizeVersionId(
    url.searchParams.get('base'),
    DEFAULT_BASE_VERSION_ID
  );
  const targetVersionId = normalizeVersionId(
    url.searchParams.get('target'),
    DEFAULT_TARGET_VERSION_ID
  );

  // Check if teacher schedule requested
  const teacher = url.searchParams.get('teacher') || url.searchParams.get('t');
  if (teacher) {
    const result = await getScheduleForFacultyWithMeta(
      teacher,
      baseVersionId,
      targetVersionId
    );

    return NextResponse.json(
      {
        success: true,
        mode: 'faculty',
        faculty: result.faculty,
        classes: result.classes,
        previousClasses: result.previousClasses,
        version: result.version,
        previousVersion: result.previousVersion,
        baseVersionId: result.baseVersionId,
        targetVersionId: result.targetVersionId,
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
        },
      }
    );
  }

  const rawSectionParam = (url.searchParams.get('section') || '68_D').trim();
  const parsed = splitSectionAndSubSection(rawSectionParam);
  const sectionId = parsed.sectionId;
  const explicitSub = url.searchParams.get('sub') as '1' | '2' | 'all' | null;
  const subSection: '1' | '2' | 'all' = explicitSub || parsed.subSection || 'all';

  const sectionMeta = getSection(sectionId);
  if (!sectionMeta) {
    return NextResponse.json(
      { success: false, error: `Section ${sectionId} not found` },
      { status: 404 }
    );
  }

  const result = await getScheduleWithMeta(
    sectionId,
    subSection,
    baseVersionId,
    targetVersionId
  );

  return NextResponse.json(
    {
      success: true,
      mode: 'student',
      section: sectionMeta,
      classes: result.classes,
      previousClasses: result.previousClasses,
      version: result.version,
      previousVersion: result.previousVersion,
      baseVersionId: result.baseVersionId,
      targetVersionId: result.targetVersionId,
    },
    {
      headers: {
        'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600',
      },
    }
  );
}
