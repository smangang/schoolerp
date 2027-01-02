import { calendarFile } from '@/app/holidays/calendar'
import { refuseFile } from '@/lib/xlsx-response'

export const GET = async (request: Request) => (await refuseFile('parent', 'student')) ?? calendarFile(request)
