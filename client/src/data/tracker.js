export const stages = ['Saved', 'Applied', 'Screening', 'Assessment', 'Interview', 'Offer Received', 'Accepted', 'Rejected', 'Withdrawn']
export const priorities = ['High', 'Medium', 'Low']
export const employment = ['Full-time', 'Part-time', 'Contract', 'Temporary', 'Internship', 'Freelance', 'Other']
export const arrangements = ['Remote', 'Hybrid', 'On-site']
export const outcomes = ['Verified', 'Limited Evidence', 'Potential Risk', 'Unable to Verify', 'Not requested']
export const categories = ['Application deadline', 'Recruiter follow-up', 'Upcoming interview', 'Pending assessment', 'Offer response', 'Custom task']
export const types = ['Technical', 'HR', 'Managerial', 'Assessment', 'Other']
export const modes = ['Online', 'Telephone', 'In-person']
export const states = ['Scheduled', 'Completed', 'Cancelled']

// Calendar dates stay date-only. Timed commitments are instants with the original IANA zone.
export function wallTime(instant, timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date(instant))
  const { year, month, day, hour, minute } = Object.fromEntries(parts.map(p => [p.type, p.value]))
  return year + '-' + month + '-' + day + 'T' + hour + ':' + minute
}

export function instantFor(local, zone) {
  const target = Date.parse(local + 'Z')
  // Try offsets on either side of a possible DST change. Use the first occurrence on a fold.
  for (const day of [-1, 1]) {
    const sample = target + day * 86400000
    const candidate = target + sample - Date.parse(wallTime(sample, zone) + 'Z')
    if (wallTime(candidate, zone) === local) return new Date(candidate)
  }
  return null
}
