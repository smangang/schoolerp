import 'server-only'
import { cache } from 'react'
import { isUuid } from '@/lib/admission-form'
import { createClient } from '@/lib/supabase/server'

/** The section's name, or null when it does not exist. */
export const getSection = cache(async (id: string) => {
  if (!isUuid(id)) return null
  const { data, error } = await (await createClient()).from('sections').select('section_name, classes!inner(name)').eq('id', id)
    .maybeSingle<{ section_name: string; classes: { name: string } }>()
  if (error) throw new Error(`Reading a section failed: ${error.message}`)
  return data && `${data.classes.name} ${data.section_name}`
})
