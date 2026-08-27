import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

type Option = {
  id: number;
  name: string;
};

type OptionPickerFieldProps<T extends Option> = {
  label: string;
  placeholder: string;
  value: T | null;
  options: T[];
  visible: boolean;
  disabled?: boolean;
  loading?: boolean;
  emptyMessage: string;
  onOpen: () => void;
  onClose: () => void;
  onSelect: (option: T) => void;
};

export function OptionPickerField<T extends Option>({
  label,
  placeholder,
  value,
  options,
  visible,
  disabled = false,
  loading = false,
  emptyMessage,
  onOpen,
  onClose,
  onSelect,
}: OptionPickerFieldProps<T>) {
  return (
    <View style={styles.wrapper}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        onPress={onOpen}
        disabled={disabled}
        style={[styles.field, disabled && styles.fieldDisabled]}
      >
        <Text style={[styles.valueText, !value && styles.placeholderText]}>
          {value?.name ?? placeholder}
        </Text>
      </Pressable>

      <Modal animationType="slide" transparent visible={visible} onRequestClose={onClose}>
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{label}</Text>
            <ScrollView contentContainerStyle={styles.listContent}>
              {loading ? (
                <Text style={styles.emptyText}>Inapakia data...</Text>
              ) : options.length === 0 ? (
                <Text style={styles.emptyText}>{emptyMessage}</Text>
              ) : (
                options.map((option) => (
                  <Pressable
                    key={option.id}
                    onPress={() => {
                      onSelect(option);
                      onClose();
                    }}
                    style={styles.optionButton}
                  >
                    <Text style={styles.optionText}>{option.name}</Text>
                  </Pressable>
                ))
              )}
            </ScrollView>

            <Pressable onPress={onClose} style={styles.closeButton}>
              <Text style={styles.closeButtonText}>Funga</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginBottom: 16,
  },
  label: {
    fontSize: 15,
    color: '#ffffff',
    fontWeight: '700',
    marginBottom: 10,
  },
  field: {
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.45)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  fieldDisabled: {
    opacity: 0.6,
  },
  valueText: {
    fontSize: 16,
    color: '#ffffff',
    fontWeight: '600',
  },
  placeholderText: {
    color: 'rgba(255, 255, 255, 0.8)',
    fontWeight: '500',
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 24, 43, 0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '75%',
    backgroundColor: '#17a2b8',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 24,
  },
  sheetTitle: {
    fontSize: 19,
    color: '#ffffff',
    fontWeight: '800',
    marginBottom: 14,
  },
  listContent: {
    paddingBottom: 12,
    gap: 10,
  },
  optionButton: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    paddingHorizontal: 16,
    paddingVertical: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
  },
  optionText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
  emptyText: {
    color: '#ffffff',
    fontSize: 14,
    lineHeight: 21,
    paddingVertical: 8,
  },
  closeButton: {
    marginTop: 8,
    borderRadius: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    paddingVertical: 15,
    alignItems: 'center',
  },
  closeButtonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
  },
});
