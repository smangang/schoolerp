import 'server-only'
import type { ReactNode } from 'react'
import { Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import { formatDate } from '@/lib/dates'
import type { Grade, ResultRow } from '@/lib/exams'
import { COBALT, INK, RULE, SchoolHead, type PdfImage } from '@/lib/pdf'
import type { SiteInfo } from '@/lib/site'

export const s = StyleSheet.create({
  page: { fontFamily: 'Anek Latin', fontSize: 10.5, color: INK, paddingVertical: 36, paddingHorizontal: 44 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  bold: { fontWeight: 700 },
  title: { marginTop: 14, marginBottom: 12, paddingVertical: 6, borderTopWidth: 1.5, borderBottomWidth: 1.5, borderColor: COBALT, flexDirection: 'row', justifyContent: 'space-between', gap: 16, alignItems: 'baseline' },
  line: { flexDirection: 'row', borderBottomWidth: 0.75, borderColor: RULE, paddingVertical: 4 },
  subject: { flex: 1, paddingRight: 10 },
  cell: { width: 72, textAlign: 'right' },
  facts: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 14, rowGap: 8 },
  fact: { width: '25%', paddingRight: 10 },
  blank: { borderBottomWidth: 0.75, borderColor: RULE, height: 20 },
  signs: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 'auto', paddingTop: 40 },
})

export function Fact({ label, value }: { label: string; value: string }) {
  return <View style={s.fact}><Text>{label}</Text><Text style={{ fontSize: 13, fontWeight: 700 }}>{value}</Text></View>
}

type CardStudent = Pick<ResultRow, 'full_name' | 'guardian_name' | 'dob' | 'roll_no' | 'admission_no' | 'remark'>

/** The page around the marks: the school and the student above, the remark, grades and signatures below. */
export function ReportPage({ title, when, section, student, grades, passNote, published, school, logo, children }: {
  title: string; when: string; section: string; student: CardStudent; grades: Grade[]; passNote: string; published: string; school: SiteInfo; logo: PdfImage | null; children: ReactNode
}) {
  return (
    <Page size="A4" style={s.page}>
      <View style={s.row}>
        <SchoolHead school={school} logo={logo} />
        {school.affiliation && <Text style={{ maxWidth: 170, textAlign: 'right' }}>{school.affiliation}</Text>}
      </View>
      <View style={s.title}>
        <Text style={{ fontSize: 15, fontWeight: 700, flexShrink: 1 }}>{title}</Text>
        <Text style={{ flexShrink: 0 }}>{when}</Text>
      </View>
      <View style={s.row}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14, fontWeight: 700 }}>{student.full_name}</Text>
          {student.guardian_name && <Text>Child of {student.guardian_name}</Text>}
          {student.dob && <Text>Born {formatDate(student.dob)}</Text>}
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={[s.bold, { fontSize: 14 }]}>{section}</Text>
          {student.roll_no && <Text>Roll no. {student.roll_no}</Text>}
          <Text>Admission no. {student.admission_no}</Text>
        </View>
      </View>
      {children}
      <View wrap={false} style={{ marginTop: 18 }}>
        <Text style={s.bold}>Class teacher’s remarks</Text>
        {student.remark ? <Text style={{ marginTop: 4 }}>{student.remark}</Text> : <><View style={s.blank} /><View style={s.blank} /></>}
        <Text style={{ marginTop: 14, fontSize: 9 }}>
          Grades: {grades.map(({ grade, from }) => `${grade} from ${from}%`).join(', ')}
        </Text>
        <Text style={{ fontSize: 9 }}>{passNote}</Text>
      </View>
      <View style={s.signs} wrap={false}>
        <Text>Class teacher</Text><Text>Parent</Text>
        <Text>Principal{school.principal_name && `, ${school.principal_name}`}</Text>
      </View>
      <Text style={{ marginTop: 10, fontSize: 9 }}>Results published on {formatDate(published)}</Text>
    </Page>
  )
}
