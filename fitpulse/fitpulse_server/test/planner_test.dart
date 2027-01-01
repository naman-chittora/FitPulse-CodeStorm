import 'dart:convert';
import 'dart:io';
import 'package:fitpulse_server/src/planner.dart';
import 'package:test/test.dart';

void main() {
  test('all 1,080 profiles agree with the original FitPulse planner', () {
    final samples =
        jsonDecode(File('test/plans.json').readAsStringSync()) as List;
    expect(samples.length, 1080);
    for (final sample in samples) {
      expect(
        buildPlan(sample['prefs']),
        sample['plan'],
        reason: sample['prefs'].toString(),
      );
    }
  });
  test('rejects invalid profiles and extra personal data', () {
    const valid = {
      'days': 3,
      'level': 'Beginner',
      'goal': 'Build muscle',
      'injury': 'None',
      'equipment': 'Dumbbells',
    };
    for (final value in [
      null,
      {},
      [],
      {...valid, 'days': 7},
      {...valid, 'days': 0},
      {...valid, 'days': '3'},
      {...valid, 'age': 20},
      {...valid, 'goal': 'xyz'},
      {...valid, 'injury': false},
      {...valid, 'equipment': 'Other'},
    ]) {
      expect(() => buildPlan(value), throwsFormatException);
    }
  });
}
