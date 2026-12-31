import 'server-only'
import { Document, Image, Page, StyleSheet, Text, View } from '@react-pdf/renderer'
import type { Exam, PaperDate } from '@/app/exams/data'
import { formatDate } from '@/lib/dates'
import { clock, paperName } from '@/lib/exams'
import { INK, RULE, SchoolHead, type PdfImage } from '@/lib/pdf'
import type { SiteInfo } from '@/lib/site'

export interface AdmitStudent {
  id: string
  full_name: string
  admission_no: string
  roll_no: number | null
  guardian_name: string | null
  photo: PdfImage | null
}

/** More papers than this do not fit on half a page. */
const HALF_PAGE_PAPERS = 9

const s = StyleSheet.create({
  page: { fontFamily: 'Anek Latin', fontSize: 10, color: INK },
  card: { paddingHorizontal: 40, paddingTop: 24, paddingBottom: 18 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 16 },
  photo: { width: 62, height: 78, objectFit: 'cover' },
  noPhoto: { width: 62, height: 78, borderWidth: 0.75, borderColor: RULE, alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', borderBottomWidth: 0.75, borderColor: RULE, paddingVertical: 3 },
  cut: { position: 'absolute', top: '50%', left: 0, right: 0, borderTopWidth: 0.75, borderStyle: 'dashed', borderColor: RULE },
})

function Card({ exam, section, papers, student, school, logo, half }: Omit<Parameters<typeof AdmitPdf>[0], 'students'> & { student: AdmitStudent; half: boolean }) {
  return (
    <View style={[s.card, { height: half ? '50%' : '100%' }]}>
      <View style={s.row}>
        <SchoolHead school={school} logo={logo} />
        <View style={{ alignItems: 'flex-end', maxWidth: 190 }}>
          <Text style={{ fontSize: 14, fontWeight: 700 }}>Admit card</Text>
          <Text style={{ textAlign: 'right' }}>{exam.name}</Text>
          <Text style={{ textAlign: 'right' }}>{exam.term}, {exam.academic_years.name}</Text>
        </View>
      </View>
      <View style={[s.row, { marginTop: 10 }]}>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 14, fontWeight: 700, maxLines: 2, textOverflow: 'ellipsis' }}>{student.full_name}</Text>
          <Text style={{ fontWeight: 700 }}>{section}{student.roll_no && `, roll no. ${student.roll_no}`}</Text>
          <Text>Admission no. {student.admission_no}</Text>
          {student.guardian_name && <Text>Child of {student.guardian_name}</Text>}
        </View>
        {/* eslint-disable-next-line jsx-a11y/alt-text -- PDF images have no alt */}
        {student.photo ? <Image src={student.photo} style={s.photo} /> : <View style={s.noPhoto}><Text>Photo</Text></View>}
      </View>
      <View style={{ marginTop: 8, borderTopWidth: 1.5, borderColor: RULE }}>
        {papers.map((paper) => (
          <View key={paper.subject_id} style={s.line}>
            <Text style={{ width: 120 }}>{formatDate(paper.paper_date!)}</Text>
            <Text style={{ width: 130 }}>{paper.start_time && clock(paper.start_time)}{paper.end_time && ` to ${clock(paper.end_time)}`}</Text>
            <Text style={{ flex: 1, fontWeight: 700 }}>{paperName(paper)}</Text>
          </View>
        ))}
      </View>
      <View style={[s.row, { marginTop: 'auto' }]}><Text>Bring this card to every paper.</Text><Text>Principal</Text></View>
    </View>
  )
}

/** Two cards on an A4 page to cut apart, or a page for each when there are many papers. */
export function AdmitPdf({ students, ...rest }: { exam: Exam; section: string; papers: PaperDate[]; students: AdmitStudent[]; school: SiteInfo; logo: PdfImage | null }) {
  const each = rest.papers.length <= HALF_PAGE_PAPERS ? 2 : 1
  const pages = Array.from({ length: Math.ceil(students.length / each) }, (_, i) => students.slice(i * each, (i + 1) * each))
  return (
    <Document title={`Admit cards, ${rest.exam.name}, ${rest.section}`} author={rest.school.school_name}>
      {pages.map((page) => (
        <Page key={page[0].id} size="A4" style={s.page}>
          {page.map((student) => <Card key={student.id} student={student} half={each === 2} {...rest} />)}
          {each === 2 && <View style={s.cut} />}
        </Page>
      ))}
    </Document>
  )
}
