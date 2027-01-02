import { refuseFile } from '@/lib/xlsx-response'
import { calendarFile } from '../calendar'

export const GET = async (request: Request) => (await refuseFile('super_admin', 'accountant', 'hr', 'teacher')) ?? calendarFile(request)
