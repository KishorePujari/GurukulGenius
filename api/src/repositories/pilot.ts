import type {Client} from './people-import.js';

export async function pilotFacts(client:Client,id:string,release:string,demo:string) {
  const result=await client.query(`SELECT
    NOT EXISTS (SELECT FROM institutions WHERE fixture_data OR upper(trim(code)) IN ($3,'GURU','DEMO_SCHOOL')
      OR lower(trim(name))='gurukul genius demo school')
      AND NOT EXISTS (SELECT FROM hr_staff_profiles WHERE institution_id=i.id AND email ILIKE '%@gurukul.demo')
      AND NOT EXISTS (SELECT FROM students WHERE institution_id=i.id AND (student_email ILIKE '%@gurukul.demo' OR student_email ILIKE '%@gis.local'
        OR student_email ILIKE 'demo.student%@gurukul.test' OR profile_photo_url LIKE '/uploads/student-photos/demo-%')) AS isolated,
    EXISTS (SELECT FROM institution_academic_years y WHERE y.institution_id=i.id AND is_active AND is_current
      AND current_date BETWEEN start_date AND end_date) AS dated,
    EXISTS (SELECT FROM students s
      JOIN campuses c ON c.id=s.campus_id AND c.institution_id=i.id AND c.is_active
      JOIN student_academic_details d ON d.student_id=s.id AND d.institution_id=i.id AND d.is_current AND d.is_active
      JOIN institution_academic_years y ON y.id=d.academic_year_id AND y.institution_id=i.id AND y.is_current AND y.is_active
      JOIN student_parents p ON p.student_id=s.id
      JOIN auth_accounts a ON (p.mobile_number=a.mobile OR p.mobile_lookup=contact_index(a.mobile))
      JOIN auth_profiles f ON f.account_id=a.id AND f.institution_id=i.id AND (f.campus_id IS NULL OR f.campus_id=c.id)
      JOIN auth_profile_roles pr ON pr.profile_id=f.id AND pr.is_active
      JOIN roles r ON r.id=pr.role_id AND r.is_active AND r.role_code='PARENT'
      WHERE s.institution_id=i.id AND s.is_active AND NOT s.soft_deleted AND f.is_active
        AND a.is_active AND NOT a.is_locked AND a.password_hash IS NOT NULL) AS linked,
    (SELECT jsonb_object_agg(item,reference) FROM pilot_acceptance WHERE institution_id=i.id
      AND release_key=$2 AND (i.pilot_launched_at IS NOT NULL OR approved_at>now()-interval '14 days')) AS approvals
    FROM institutions i WHERE i.id=$1`,[id,release,demo]);
  return result.rows[0];
}

export async function signOff(client:Client,id:string,release:string,item:string,reference:string|null,actor:string) {
  if(reference) await client.query(`INSERT INTO pilot_acceptance(institution_id,release_key,item,reference,approved_by)
    VALUES($1,$2,$3,$4,$5) ON CONFLICT(institution_id,release_key,item)
    DO UPDATE SET reference=$4,approved_by=$5,approved_at=now()`,[id,release,item,reference,actor]);
  else await client.query('DELETE FROM pilot_acceptance WHERE institution_id=$1 AND release_key=$2 AND item=$3',[id,release,item]);
}
