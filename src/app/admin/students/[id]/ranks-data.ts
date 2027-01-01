import 'server-only'
import { cache } from 'react'
import { createClient } from '@/lib/supabase/server'

/** One published school year. Families get no rank when the year report hides ranks. */
export interface YearRank { year: string; class_name: string; rank: number | null; class_size: number; score: number; merit: boolean }

/** Newest first. */
export const getRanks = cache(async (student: string): Promise<YearRank[]> => {
  const { data, error } = await (await createClient()).rpc('student_ranks', { target_student: student })
  if (error) throw new Error(`Reading a student's ranks failed: ${error.message}`)
  return data
})

export const rankText = ({ rank, class_name, class_size }: YearRank) => `rank ${rank} of ${class_size} in ${class_name}`
