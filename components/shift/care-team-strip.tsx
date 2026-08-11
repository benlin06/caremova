import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { useCareTeam, type CareTeamMember, type MembershipRole } from '@/hooks/use-care-team';
import { useThemeColor } from '@/hooks/use-theme-color';
import { ROLE_LABEL } from '@/lib/roles';

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

function MemberAvatar({ member }: { member: CareTeamMember }) {
  const accentSoft = useThemeColor({}, 'accentSoft');
  const accent = useThemeColor({}, 'accent');
  const muted = useThemeColor({}, 'muted');

  return (
    <View style={styles.member} accessibilityLabel={`${member.name}, ${ROLE_LABEL[member.role]}`}>
      <View style={[styles.avatar, { backgroundColor: accentSoft }]}>
        <Text style={[styles.avatarText, { color: accent }]}>{initials(member.name)}</Text>
      </View>
      <Text style={[styles.name, { color: muted }]} numberOfLines={1}>
        {member.name.split(/\s+/)[0]}
      </Text>
    </View>
  );
}

// Only the roles that actually take shifts. The Shift tab is the
// who's-covering-the-patient view, so family and family_admin — who can read
// and message but never work a shift — are noise here and made the strip look
// like a bigger rota than it is. The full roster, every role included, stays
// on the Patient tab (see patient-profile-screen.tsx's Care Team section).
const SHIFT_ROLES: MembershipRole[] = ['primary_caretaker', 'caretaker'];

// A read-only roster strip — no onPress, per spec (not interactive yet).
export function CareTeamStrip({ patientId }: { patientId: string }) {
  const { members, loading } = useCareTeam(patientId);
  const muted = useThemeColor({}, 'muted');

  const caretakers = members.filter((member) => SHIFT_ROLES.includes(member.role));

  if (!loading && caretakers.length === 0) return null;

  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: muted }]}>Care Team</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {caretakers.map((member) => (
          <MemberAvatar key={member.id} member={member} />
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  section: {
    gap: 8,
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  row: {
    flexDirection: 'row',
    gap: 16,
    paddingRight: 8,
  },
  member: {
    alignItems: 'center',
    gap: 4,
    width: 56,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 15,
    fontWeight: '700',
  },
  name: {
    fontSize: 11,
    fontWeight: '500',
    textAlign: 'center',
  },
});
