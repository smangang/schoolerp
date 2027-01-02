import { yearCards } from '@/app/exams/year/year-cards'
import { getChildYear } from '@/app/family/data'

/** The same card as the school prints. The database returns only published years of the family's own children. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string; year: string }> }) {
  const { id, year } = await params
  const result = await getChildYear(year, id)
  if (!result) return new Response('Not found', { status: 404 })
  const { student, section, ...results } = result
  return yearCards({ year: result.year, section, settings: result, results: { ...results, students: [student] }, name: `Year report card ${result.year} ${student.full_name}` })
}
