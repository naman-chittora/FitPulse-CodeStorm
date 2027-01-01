import 'dart:convert';
import 'dart:io' show File, Directory;
import 'src/generated/serverpod.dart';
import 'src/planner.dart';

class PlanRoute extends Route {
  PlanRoute() : super(methods: {Method.post});

  @override
  Future<Result> handleCall(Session session, Request request) async {
    try {
      final prefs = jsonDecode(await request.readAsString(maxLength: 2048));
      final plan = buildPlan(prefs);
      return Response.ok(
        body: Body.fromString(
          jsonEncode({
            'plan': plan,
            'source': 'Serverpod · Rule-based',
          }),
          mimeType: MimeType.json,
        ),
      );
    } on FormatException {
      return Response.badRequest(
        body: Body.fromString(
          '{"error":"Invalid plan settings"}',
          mimeType: MimeType.json,
        ),
      );
    } on MaxBodySizeExceeded {
      return Response.contentTooLarge();
    }
  }
}

void run(List<String> args) async {
  final pod = Serverpod(args);
  final web = pod.webServer;
  web.addRoute(PlanRoute(), '/api/plan');
  web.addRoute(StaticRoute.file(File('web/site/coach.html')), '/coach');
  web.addRoute(StaticRoute.file(File('web/site/index.html')), '/');
  web.addRoute(StaticRoute.directory(Directory('web/site')), '/');
  await pod.start();
}
