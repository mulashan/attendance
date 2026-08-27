import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

type PhotoSlotCardProps = {
  index: number;
  title: string;
  hint: string;
  imageUri?: string;
  onPress: () => void;
};

export function PhotoSlotCard({
  index,
  title,
  hint,
  imageUri,
  onPress,
}: PhotoSlotCardProps) {
  return (
    <Pressable onPress={onPress} style={styles.card}>
      {imageUri ? (
        <Image source={{ uri: imageUri }} style={styles.image} />
      ) : (
        <View style={styles.placeholder}>
          <Text style={styles.placeholderTitle}>{title}</Text>
          <Text style={styles.placeholderIndex}>Slot {index + 1}</Text>
          <Text style={styles.placeholderText}>{hint}</Text>
        </View>
      )}
      {imageUri ? (
        <View style={styles.successBadge}>
          <Text style={styles.successText}>{title}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '48%',
    aspectRatio: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderRadius: 18,
    overflow: 'hidden',
    marginBottom: 14,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  placeholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  placeholderTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: '#ffffff',
    marginBottom: 4,
    textAlign: 'center',
  },
  placeholderIndex: {
    color: 'rgba(255, 255, 255, 0.82)',
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 8,
  },
  placeholderText: {
    textAlign: 'center',
    color: '#ffffff',
    fontSize: 13,
    lineHeight: 18,
  },
  successBadge: {
    position: 'absolute',
    left: 10,
    right: 10,
    bottom: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 999,
    backgroundColor: 'rgba(9, 17, 28, 0.72)',
  },
  successText: {
    color: '#ffffff',
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
});
