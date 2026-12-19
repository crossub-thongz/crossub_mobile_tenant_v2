import { View } from 'react-native';

/** Top line points right with only the upper diagonal. Bottom line points left with only the lower diagonal. */
export function SwitchArrows({ size = 20, color }: { size?: number; color: string }) {
  const unit = size / 24;
  const stroke = Math.max(1.6, 1.8 * unit);
  const shaft = (top: number) => (
    <View
      style={{
        position: 'absolute',
        left: 4 * unit,
        top: top * unit - stroke / 2,
        width: 16 * unit,
        height: stroke,
        borderRadius: stroke,
        backgroundColor: color,
      }}
    />
  );
  const arm = (left: number, top: number, rotate: string) => (
    <View
      style={{
        position: 'absolute',
        left: left * unit,
        top: top * unit,
        width: 6.5 * unit,
        height: stroke,
        borderRadius: stroke,
        backgroundColor: color,
        transform: [{ rotate }],
      }}
    />
  );
  return (
    <View style={{ width: size, height: size }}>
      {shaft(7)}
      {arm(14.4, 3.1, '42deg')}
      {shaft(17)}
      {arm(3.2, 18.4, '42deg')}
    </View>
  );
}
