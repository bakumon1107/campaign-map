import {
  adminClient,
  cleanupTestUser,
  createTestUser,
  getAnonClient,
} from "../utils";

/**
 * 図形の読み書きは Server Action（service_role）からだけ行う。
 * 公開キーでは、ログインしていてもいなくても直接読み書きできないことを確かめる。
 */
describe("posting_shapes テーブルのRLSテスト", () => {
  let testUser: Awaited<ReturnType<typeof createTestUser>>;
  let eventId: string;
  let shapeId: string;

  const polygon = {
    type: "Polygon",
    coordinates: [
      [
        [130.4, 33.59],
        [130.401, 33.59],
        [130.401, 33.591],
        [130.4, 33.59],
      ],
    ],
  };

  beforeEach(async () => {
    testUser = await createTestUser(`${crypto.randomUUID()}@example.com`);

    const { data: event, error: eventError } = await adminClient
      .from("posting_events")
      .insert({
        slug: `rls-test-${crypto.randomUUID()}`,
        title: "RLSテスト",
        // 有効にすると他の有効なイベントが自動で終了するため、テスト用は無効のまま作る
        is_active: false,
      })
      .select()
      .single();
    if (eventError) throw eventError;
    eventId = event.id;

    const { data: shape, error: shapeError } = await adminClient
      .from("posting_shapes")
      .insert({
        type: "polygon",
        coordinates: polygon,
        event_id: eventId,
        user_id: testUser.user.userId,
        memo: "テストメモ",
      })
      .select()
      .single();
    if (shapeError) throw shapeError;
    shapeId = shape.id;
  });

  afterEach(async () => {
    if (eventId) {
      await adminClient.from("posting_shapes").delete().eq("event_id", eventId);
      await adminClient.from("posting_events").delete().eq("id", eventId);
    }
    if (testUser) {
      await cleanupTestUser(testUser.user.userId);
    }
  });

  it("匿名ユーザーは図形を読めない", async () => {
    const { data, error } = await getAnonClient()
      .from("posting_shapes")
      .select("*")
      .eq("id", shapeId);
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it("認証済みユーザーも公開キーで直接図形を読めない", async () => {
    const { data, error } = await testUser.client
      .from("posting_shapes")
      .select("*")
      .eq("id", shapeId);
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it("認証済みユーザーも公開キーで直接図形を作れない", async () => {
    const { error } = await testUser.client.from("posting_shapes").insert({
      type: "polygon",
      coordinates: polygon,
      event_id: eventId,
      user_id: testUser.user.userId,
    });
    expect(error?.code).toBe("42501");
  });

  it("作成者でも公開キーで直接配布枚数を書き換えられない", async () => {
    await testUser.client
      .from("posting_shapes")
      .update({ status: "completed", posting_count: 99999 })
      .eq("id", shapeId);

    const { data } = await adminClient
      .from("posting_shapes")
      .select("status, posting_count")
      .eq("id", shapeId)
      .single();
    expect(data).toEqual({ status: "planned", posting_count: null });
  });

  it("作成者でも公開キーで直接削除できない", async () => {
    await testUser.client.from("posting_shapes").delete().eq("id", shapeId);

    const { data } = await adminClient
      .from("posting_shapes")
      .select("id")
      .eq("id", shapeId);
    expect(data).toHaveLength(1);
  });
});
