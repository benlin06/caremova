import { StyleSheet, Text, TextInput, View } from 'react-native';

import { DateField } from '@/components/ui/date-field';
import { useThemeColor } from '@/hooks/use-theme-color';
import type { PatientCreateValues } from '@/lib/create-patient';

type PatientCreateFieldsProps = {
  values: PatientCreateValues;
  onChange: (patch: Partial<PatientCreateValues>) => void;
  disabled?: boolean;
};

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

      {/* Not a picker. Creating a patient makes you its primary caretaker,
          full stop — create_patient() no longer takes a role, because a
          creator who chose anything else left the team with nobody able to
          invite, edit or promote (see
          20260811000000_create_patient_always_primary.sql). Stating the
          outcome plus the way out of it is more useful here than four
          radio buttons, three of which were traps. */}
      <View style={[styles.roleNote, { borderColor: border, backgroundColor: surface }]}>
        <Text style={[styles.roleNoteTitle, { color: text }]}>
          You&apos;ll be the primary caretaker
        </Text>
        <Text style={[styles.roleNoteBody, { color: muted }]}>
          That means you can invite the rest of the team, edit patient details and manage
          medications. If someone else runs this care team, invite them and hand the role over —
          we&apos;ll offer that as soon as this patient is created.
        </Text>
      </View>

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
  roleNote: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 14,
    gap: 4,
  },
  roleNoteTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  roleNoteBody: {
    fontSize: 13,
    lineHeight: 18,
  },
});
