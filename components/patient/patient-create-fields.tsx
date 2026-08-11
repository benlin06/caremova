import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { DateField } from '@/components/ui/date-field';
import type { MembershipRole } from '@/hooks/use-care-team';
import { useThemeColor } from '@/hooks/use-theme-color';
import type { PatientCreateValues } from '@/lib/create-patient';
import { ROLE_LABEL } from '@/lib/roles';

type PatientCreateFieldsProps = {
  values: PatientCreateValues;
  onChange: (patch: Partial<PatientCreateValues>) => void;
  disabled?: boolean;
};

// What each role means for the person creating the patient — spelled out
// because the choice is not reversible from inside the app for three of the
// four options (only a primary_caretaker can invite anyone at all, so a
// creator who picks something else has no way to grow the team; see the note
// in 20260810010000_create_patient_role_and_contacts.sql).
const ROLE_HINT: Record<MembershipRole, string> = {
  primary_caretaker: 'Full access. Invite the rest of the team, edit the patient, manage meds.',
  caretaker: 'Log care and work shifts. Cannot invite anyone or edit patient details.',
  family_admin: 'Read-only on care records; can invite family members.',
  family: 'Read-only. Cannot invite anyone.',
};

const ROLE_OPTIONS: MembershipRole[] = ['primary_caretaker', 'caretaker', 'family_admin', 'family'];

function Field({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  const muted = useThemeColor({}, 'muted');
  return (
    <View style={styles.section}>
      <Text style={[styles.label, { color: muted }]}>{label}</Text>
      {children}
    </View>
  );
}

// The create-a-patient form body, shared by the onboarding screen and the
// "add another patient" sheet so the two can't drift apart again (they were
// already duplicating name/DOB/conditions before emergency contact, doctor,
// and the role picker were added on top).
//
// Everything except Name is optional.
export function PatientCreateFields({ values, onChange, disabled }: PatientCreateFieldsProps) {
  const text = useThemeColor({}, 'text');
  const muted = useThemeColor({}, 'muted');
  const border = useThemeColor({}, 'border');
  const surface = useThemeColor({}, 'surface');
  const accent = useThemeColor({}, 'accent');

  const inputStyle = [styles.input, { color: text, borderColor: border, backgroundColor: surface }];

  return (
    <View style={styles.form}>
      <Field label="Patient Name">
        <TextInput
          style={inputStyle}
          placeholder="Full name"
          placeholderTextColor={muted}
          value={values.name}
          onChangeText={(name) => onChange({ name })}
          editable={!disabled}
        />
      </Field>

      <Field label="Date of Birth (optional)">
        <DateField value={values.dob} onChange={(dob) => onChange({ dob })} disabled={disabled} />
      </Field>

      <Field label="Primary Conditions (optional)">
        <TextInput
          style={[...inputStyle, styles.multiline]}
          placeholder="Separate with commas, e.g. Dementia, Type 2 diabetes"
          placeholderTextColor={muted}
          value={values.primaryConditions}
          onChangeText={(primaryConditions) => onChange({ primaryConditions })}
          editable={!disabled}
          multiline
          numberOfLines={3}
          textAlignVertical="top"
        />
      </Field>

      {/* Rendered as full-width rows rather than PillSelect chips: each
          option carries a sentence of consequence, which chips have nowhere
          to put. */}
      <Field label="Your Role">
        <View style={[styles.roleCard, { borderColor: border, backgroundColor: surface }]}>
          {ROLE_OPTIONS.map((role, i) => {
            const selected = values.role === role;
            return (
              <Pressable
                key={role}
                onPress={() => onChange({ role })}
                disabled={disabled}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                style={({ pressed }) => [
                  styles.roleRow,
                  i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border },
                  (pressed || disabled) && styles.dim,
                ]}>
                <View
                  style={[
                    styles.radio,
                    { borderColor: selected ? accent : border },
                    selected && { borderWidth: 6 },
                  ]}
                />
                <View style={styles.roleText}>
                  <Text style={[styles.roleLabel, { color: text }]}>
                    {ROLE_LABEL[role]}
                    {role === 'primary_caretaker' ? ' · default' : ''}
                  </Text>
                  <Text style={[styles.roleHint, { color: muted }]}>{ROLE_HINT[role]}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>
        {values.role !== 'primary_caretaker' && (
          <Text style={[styles.roleWarning, { color: muted }]}>
            This patient will have no primary caretaker. Only a primary caretaker can invite the
            rest of the team or edit patient details, so you won&apos;t be able to add anyone from
            here afterwards.
          </Text>
        )}
      </Field>

      <Field label="Emergency Contact (optional)">
        <TextInput
          style={inputStyle}
          placeholder="Name"
          placeholderTextColor={muted}
          value={values.emergencyContactName}
          onChangeText={(emergencyContactName) => onChange({ emergencyContactName })}
          editable={!disabled}
        />
        <TextInput
          style={inputStyle}
          placeholder="Phone"
          placeholderTextColor={muted}
          keyboardType="phone-pad"
          value={values.emergencyContactPhone}
          onChangeText={(emergencyContactPhone) => onChange({ emergencyContactPhone })}
          editable={!disabled}
        />
      </Field>

      <Field label="Primary Doctor (optional)">
        <TextInput
          style={inputStyle}
          placeholder="Name"
          placeholderTextColor={muted}
          value={values.primaryDoctorName}
          onChangeText={(primaryDoctorName) => onChange({ primaryDoctorName })}
          editable={!disabled}
        />
        <TextInput
          style={inputStyle}
          placeholder="Phone"
          placeholderTextColor={muted}
          keyboardType="phone-pad"
          value={values.primaryDoctorPhone}
          onChangeText={(primaryDoctorPhone) => onChange({ primaryDoctorPhone })}
          editable={!disabled}
        />
      </Field>
    </View>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: 16,
  },
  section: {
    gap: 8,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.3,
  },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
  },
  multiline: {
    minHeight: 76,
  },
  roleCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    overflow: 'hidden',
  },
  roleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    marginTop: 2,
  },
  roleText: {
    flexShrink: 1,
    gap: 2,
  },
  roleLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
  roleHint: {
    fontSize: 13,
    lineHeight: 17,
  },
  roleWarning: {
    fontSize: 13,
    lineHeight: 17,
  },
  dim: {
    opacity: 0.6,
  },
});
