import 'catalogue.dart';

const _groups = [
  {'Chest', 'Shoulders', 'Triceps'},
  {'Upper back', 'Biceps', 'Traps', 'Forearms', 'Lower back'},
  {'Quads', 'Hamstrings', 'Glutes', 'Calves', 'Adductors'},
  {'Abs', 'Obliques'},
];
const _targets = {
  'Build muscle': '3 × 10',
  'Build strength': '3 × 6',
  'General fitness': '2 × 12',
};
const _week = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/// The same preference filters and rotation as frontend/lib/training.ts.
/// No personal details or workout history are needed.
List<Map<String, Object>> buildPlan(Object? data) {
  const fields = {'level', 'goal', 'days', 'equipment', 'injury'};
  if (data is! Map<String, dynamic> ||
      data.length != fields.length ||
      !fields.every(data.containsKey) ||
      ![
        'level',
        'equipment',
        'injury',
        'goal',
      ].every((k) => data[k] is String && !(data[k] as String).contains('|'))) {
    throw const FormatException('Expected five preferences');
  }
  final days = data['days'];
  final target = _targets[data['goal']];
  final pool =
      pools[[data['level'], data['equipment'], data['injury']].join('|')];
  if (days is! int || days < 1 || days > 6 || target == null || pool == null) {
    throw const FormatException('Invalid plan settings');
  }
  final count = data['level'] == 'Beginner' ? 4 : 5;
  return List.generate(days, (i) {
    final (title, focus) = switch (days) {
      <= 3 => ('Mixed', [0, 1, 2, 3]),
      4 => i.isEven ? ('Upper', [0, 1]) : ('Lower + core', [2, 3]),
      _ => [
        ('Push + core', [0, 3]),
        ('Pull + core', [1, 3]),
        ('Legs + core', [2, 3]),
      ][i % 3],
    };
    final ids = <int>[];
    final used = <String>{};
    for (var round = 0; round < 4 && ids.length < count; round++) {
      for (final group in focus) {
        final available = pool.where((id) {
          final muscle = muscles[id.toString()]!;
          return _groups[group].contains(muscle) && !used.contains(muscle);
        }).toList();
        if (available.isEmpty || ids.length >= count) continue;
        final move = available[(days <= 3 ? i : i ~/ 2) % available.length];
        ids.add(move);
        used.add(muscles[move.toString()]!);
      }
    }
    return <String, Object>{
      'name': '${_week[i * 7 ~/ days]} · $title',
      'ids': ids,
      'target': target,
    };
  });
}
