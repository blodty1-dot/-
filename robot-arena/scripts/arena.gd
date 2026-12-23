extends Node3D
## Боевая арена: спавн команд 1v1/2v2 против ботов ИИ, таймер раунда 90 секунд,
## награда монетами и возврат в лобби. Камера следует за игроком (вид 3/4).

const ROBOT_SCENE := preload("res://scenes/robot.tscn")
const FLOOR_TEXTURE := preload("res://assets/textures/arena_floor.png")
const WALL_TEXTURE := preload("res://assets/textures/arena_wall.png")
const ROUND_TIME := 90.0
const ARENA_SIZE := 32.0
const PLAYER_SPAWN_Z := -11.0
const ENEMY_SPAWN_Z := 11.0

var teams: Dictionary = {}
var round_timer := ROUND_TIME
var round_over := false
var mode := "1v1"

var camera: Camera3D
var time_label: Label
var result_label: Label
var btn_lobby: Button
var player_vbox: VBoxContainer
var enemy_vbox: VBoxContainer
## Робот (Node) -> ProgressBar с его HP.
var bars: Dictionary = {}


func _ready() -> void:
    mode = GameData.arena_mode
    ## Арена продолжает работать при паузе, чтобы нажималась кнопка «В лобби».
    process_mode = Node.PROCESS_MODE_ALWAYS
    _build_arena()
    _build_hud()
    _spawn_teams()


func _process(delta: float) -> void:
    _update_camera()
    if round_over:
        return
    round_timer -= delta
    if round_timer <= 0.0:
        round_timer = 0.0
        _end_round_by_time()
        return
    time_label.text = "Время раунда: %d" % int(ceil(round_timer))


## ---------- Построение арены ----------

func _build_arena() -> void:
    var world_environment := WorldEnvironment.new()
    var environment := Environment.new()
    environment.background_mode = Environment.BG_COLOR
    environment.background_color = Color(0.025, 0.035, 0.07)
    environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
    environment.ambient_light_color = Color(0.42, 0.52, 0.72)
    environment.ambient_light_energy = 0.65
    environment.tonemap_mode = Environment.TONE_MAPPER_FILMIC
    world_environment.environment = environment
    add_child(world_environment)

    var light := DirectionalLight3D.new()
    light.rotation_degrees = Vector3(-55, -30, 0)
    light.light_color = Color(0.78, 0.86, 1.0)
    light.light_energy = 1.15
    light.shadow_enabled = true
    add_child(light)

    var center_light := OmniLight3D.new()
    center_light.position = Vector3(0, 5, 0)
    center_light.light_color = Color(0.20, 0.65, 1.0)
    center_light.light_energy = 2.0
    center_light.omni_range = 18.0
    add_child(center_light)

    var half := ARENA_SIZE / 2.0

    var floor_mesh := MeshInstance3D.new()
    var floor_box := BoxMesh.new()
    floor_box.size = Vector3(ARENA_SIZE, 0.5, ARENA_SIZE)
    var floor_mat := StandardMaterial3D.new()
    floor_mat.albedo_color = Color(0.72, 0.80, 0.95)
    floor_mat.albedo_texture = FLOOR_TEXTURE
    floor_mat.uv1_scale = Vector3(8, 8, 1)
    floor_mat.roughness = 0.85
    floor_box.material = floor_mat
    floor_mesh.mesh = floor_box
    floor_mesh.position = Vector3(0, -0.25, 0)
    add_child(floor_mesh)

    var floor_body := StaticBody3D.new()
    var floor_col := CollisionShape3D.new()
    var floor_shape := BoxShape3D.new()
    floor_shape.size = Vector3(ARENA_SIZE, 0.5, ARENA_SIZE)
    floor_col.shape = floor_shape
    floor_col.position = Vector3(0, -0.25, 0)
    floor_body.add_child(floor_col)
    add_child(floor_body)

    _add_wall(Vector3(0, 1, -half), Vector3(ARENA_SIZE, 2, 0.5))
    _add_wall(Vector3(0, 1, half), Vector3(ARENA_SIZE, 2, 0.5))
    _add_wall(Vector3(-half, 1, 0), Vector3(0.5, 2, ARENA_SIZE))
    _add_wall(Vector3(half, 1, 0), Vector3(0.5, 2, ARENA_SIZE))

    var corners: Array[Vector2] = [Vector2(-1, -1), Vector2(1, -1), Vector2(-1, 1), Vector2(1, 1)]
    for corner in corners:
        var pillar := MeshInstance3D.new()
        var pillar_mesh := CylinderMesh.new()
        pillar_mesh.top_radius = 0.6
        pillar_mesh.bottom_radius = 0.6
        pillar_mesh.height = 4.0
        var pillar_mat := StandardMaterial3D.new()
        pillar_mat.albedo_color = Color(0.3, 0.32, 0.38)
        pillar_mesh.material = pillar_mat
        pillar.mesh = pillar_mesh
        pillar.position = Vector3(corner.x * (half - 1.0), 2.0, corner.y * (half - 1.0))
        add_child(pillar)

    _add_arena_markings(half)

    camera = Camera3D.new()
    camera.position = Vector3(0, 20, 3)
    camera.rotation_degrees = Vector3(-55, 0, 0)
    camera.fov = 70.0
    add_child(camera)
    camera.make_current()


func _add_arena_markings(half: float) -> void:
    _add_flat_disk(Vector3(0, 0.025, 0), 3.2, Color(0.08, 0.45, 0.65, 0.38))
    _add_flat_disk(Vector3(0, 0.03, PLAYER_SPAWN_Z), 1.5, Color(0.10, 0.55, 1.0, 0.42))
    _add_flat_disk(Vector3(0, 0.03, ENEMY_SPAWN_Z), 1.5, Color(1.0, 0.20, 0.28, 0.42))
    _add_flat_disk(Vector3(-4.0, 0.03, PLAYER_SPAWN_Z), 1.1, Color(0.10, 0.55, 1.0, 0.30))
    _add_flat_disk(Vector3(4.0, 0.03, PLAYER_SPAWN_Z), 1.1, Color(0.10, 0.55, 1.0, 0.30))
    _add_flat_disk(Vector3(-4.0, 0.03, ENEMY_SPAWN_Z), 1.1, Color(1.0, 0.20, 0.28, 0.30))
    _add_flat_disk(Vector3(4.0, 0.03, ENEMY_SPAWN_Z), 1.1, Color(1.0, 0.20, 0.28, 0.30))

    var accent := OmniLight3D.new()
    accent.position = Vector3(0, 3, ENEMY_SPAWN_Z)
    accent.light_color = Color(1.0, 0.20, 0.35)
    accent.light_energy = 1.2
    accent.omni_range = 10.0
    add_child(accent)

    var corner_light := OmniLight3D.new()
    corner_light.position = Vector3(half - 2.0, 3, -half + 2.0)
    corner_light.light_color = Color(0.45, 0.25, 1.0)
    corner_light.light_energy = 1.0
    corner_light.omni_range = 9.0
    add_child(corner_light)


func _add_flat_disk(pos: Vector3, radius: float, color: Color) -> void:
    var disk := MeshInstance3D.new()
    var disk_mesh := CylinderMesh.new()
    disk_mesh.top_radius = radius
    disk_mesh.bottom_radius = radius
    disk_mesh.height = 0.04
    var material := StandardMaterial3D.new()
    material.albedo_color = color
    material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
    material.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
    disk_mesh.material = material
    disk.mesh = disk_mesh
    disk.position = pos
    add_child(disk)


func _add_wall(pos: Vector3, size: Vector3) -> void:
    var wall_body := StaticBody3D.new()
    var mesh_instance := MeshInstance3D.new()
    var box := BoxMesh.new()
    box.size = size
    var mat := StandardMaterial3D.new()
    mat.albedo_color = Color(0.62, 0.70, 0.86)
    mat.albedo_texture = WALL_TEXTURE
    mat.uv1_scale = Vector3(maxf(1.0, size.x / 4.0), maxf(1.0, size.y / 2.0), 1.0)
    mat.roughness = 0.65
    box.material = mat
    mesh_instance.mesh = box
    mesh_instance.position = pos
    wall_body.add_child(mesh_instance)

    var strip := MeshInstance3D.new()
    var strip_mesh := BoxMesh.new()
    strip_mesh.size = Vector3(size.x + 0.08, 0.08, size.z + 0.08)
    var strip_mat := StandardMaterial3D.new()
    strip_mat.albedo_color = Color(0.10, 0.75, 1.0)
    strip_mat.emission_enabled = true
    strip_mat.emission = Color(0.10, 0.55, 1.0)
    strip_mat.emission_energy_multiplier = 1.8
    strip_mesh.material = strip_mat
    strip.mesh = strip_mesh
    strip.position = pos + Vector3(0, size.y * 0.5, 0)
    wall_body.add_child(strip)

    var col := CollisionShape3D.new()
    var shape := BoxShape3D.new()
    shape.size = size
    col.shape = shape
    col.position = pos
    wall_body.add_child(col)
    add_child(wall_body)


## ---------- Спавн команд ----------

func _spawn_teams() -> void:
    teams = {1: [], 2: []}
    var my_data: Dictionary = GameData.get_active_robot()
    if my_data.is_empty():
        my_data = GameData.create_robot("Спарки")

    var ally_x: Array[float] = [-4.0, 4.0]
    var enemy_x: Array[float] = [4.0, -4.0]

    var player: CharacterBody3D = ROBOT_SCENE.instantiate()
    player.process_mode = Node.PROCESS_MODE_PAUSABLE
    player.setup(my_data, 1, true, self)
    add_child(player)
    player.global_position = Vector3(0, 0.2, PLAYER_SPAWN_Z)
    teams[1].append(player)
    player.died.connect(_on_robot_died)
    player.stats_changed.connect(_on_robot_stats_changed)
    _add_bar_row(player_vbox, player)

    if mode == "2v2":
        var ally: CharacterBody3D = ROBOT_SCENE.instantiate()
        ally.process_mode = Node.PROCESS_MODE_PAUSABLE
        ally.setup(GameData.generate_bot_data(int(my_data["level"]), true), 1, false, self)
        add_child(ally)
        ally.global_position = Vector3(ally_x[0], 0.2, PLAYER_SPAWN_Z)
        teams[1].append(ally)
        ally.died.connect(_on_robot_died)
        ally.stats_changed.connect(_on_robot_stats_changed)
        _add_bar_row(player_vbox, ally)

    var enemy_count := 2 if mode == "2v2" else 1
    for i in range(enemy_count):
        var bot: CharacterBody3D = ROBOT_SCENE.instantiate()
        bot.process_mode = Node.PROCESS_MODE_PAUSABLE
        bot.setup(GameData.generate_bot_data(int(my_data["level"]), false), 2, false, self)
        add_child(bot)
        bot.global_position = Vector3(enemy_x[i], 0.2, ENEMY_SPAWN_Z)
        teams[2].append(bot)
        bot.died.connect(_on_robot_died)
        bot.stats_changed.connect(_on_robot_stats_changed)
        _add_bar_row(enemy_vbox, bot)

    _update_all_bars()


## Бот ИИ запрашивает живых противников своей команды.
func get_alive_enemies(team: int) -> Array:
    var enemies: Array = []
    var roster: Variant = teams.get(3 - team, [])
    for robot: Node in roster:
        if bool(robot.get("alive")):
            enemies.append(robot)
    return enemies


## ---------- Интерфейс ----------

func _build_hud() -> void:
    var hud := CanvasLayer.new()
    add_child(hud)

    var margin := MarginContainer.new()
    margin.set_anchors_preset(Control.PRESET_FULL_RECT)
    margin.add_theme_constant_override("margin_left", 16)
    margin.add_theme_constant_override("margin_right", 16)
    margin.add_theme_constant_override("margin_top", 16)
    margin.add_theme_constant_override("margin_bottom", 16)
    margin.mouse_filter = Control.MOUSE_FILTER_IGNORE
    hud.add_child(margin)

    var top_bar := HBoxContainer.new()
    top_bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
    margin.add_child(top_bar)

    player_vbox = VBoxContainer.new()
    player_vbox.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
    player_vbox.mouse_filter = Control.MOUSE_FILTER_IGNORE
    top_bar.add_child(player_vbox)

    var spacer_left := Control.new()
    spacer_left.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    spacer_left.mouse_filter = Control.MOUSE_FILTER_IGNORE
    top_bar.add_child(spacer_left)

    time_label = GameData.make_label("Время раунда: %d" % int(ROUND_TIME), 26)
    time_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
    top_bar.add_child(time_label)

    var spacer_right := Control.new()
    spacer_right.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    spacer_right.mouse_filter = Control.MOUSE_FILTER_IGNORE
    top_bar.add_child(spacer_right)

    enemy_vbox = VBoxContainer.new()
    enemy_vbox.size_flags_horizontal = Control.SIZE_SHRINK_END
    enemy_vbox.mouse_filter = Control.MOUSE_FILTER_IGNORE
    top_bar.add_child(enemy_vbox)

    var bottom_anchor := VBoxContainer.new()
    bottom_anchor.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
    bottom_anchor.grow_vertical = Control.GROW_DIRECTION_BEGIN
    bottom_anchor.offset_bottom = -12
    bottom_anchor.mouse_filter = Control.MOUSE_FILTER_IGNORE
    hud.add_child(bottom_anchor)
    var hint := GameData.make_label("WASD — движение | ЛКМ — удар | F (удерживать) — блок", 16, Color(0.8, 0.8, 0.85))
    hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
    bottom_anchor.add_child(hint)

    var center := CenterContainer.new()
    center.set_anchors_preset(Control.PRESET_FULL_RECT)
    center.mouse_filter = Control.MOUSE_FILTER_IGNORE
    hud.add_child(center)
    var center_box := VBoxContainer.new()
    center_box.alignment = BoxContainer.ALIGNMENT_CENTER
    center_box.add_theme_constant_override("separation", 16)
    center_box.custom_minimum_size = Vector2(640, 0)
    center.add_child(center_box)

    result_label = GameData.make_label("", 36)
    result_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
    result_label.autowrap_mode = TextServer.AUTOWRAP_OFF
    center_box.add_child(result_label)

    btn_lobby = GameData.make_icon_button("В лобби", "res://assets/icons/home.png", 20)
    btn_lobby.visible = false
    btn_lobby.custom_minimum_size = Vector2(220, 50)
    btn_lobby.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
    btn_lobby.pressed.connect(_go_to_lobby)
    center_box.add_child(btn_lobby)


func _add_bar_row(vbox: VBoxContainer, robot: Node) -> void:
    var row := HBoxContainer.new()
    row.mouse_filter = Control.MOUSE_FILTER_IGNORE
    vbox.add_child(row)

    var robot_name := "?"
    var robot_data: Variant = robot.get("data")
    if typeof(robot_data) == TYPE_DICTIONARY:
        robot_name = String(robot_data.get("name", "?"))
    var label := GameData.make_label(robot_name, 16)
    label.custom_minimum_size = Vector2(130, 0)
    row.add_child(label)

    var bar := ProgressBar.new()
    bar.min_value = 0
    bar.max_value = int(robot.get("max_hp"))
    bar.value = int(robot.get("hp"))
    bar.show_percentage = false
    bar.custom_minimum_size = Vector2(150, 16)
    bar.size_flags_vertical = Control.SIZE_SHRINK_CENTER
    bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
    row.add_child(bar)

    bars[robot] = bar


func _on_robot_stats_changed(robot: Node) -> void:
    var bar: Variant = bars.get(robot)
    if bar is ProgressBar:
        (bar as ProgressBar).value = int(robot.get("hp"))


func _update_all_bars() -> void:
    for robot: Node in bars.keys():
        var bar: Variant = bars[robot]
        if bar is ProgressBar:
            (bar as ProgressBar).value = int(robot.get("hp"))


## ---------- Ход раунда ----------

func _on_robot_died(_robot: Node) -> void:
    _update_all_bars()
    if round_over:
        return
    if _count_alive(2) == 0:
        _end_round(true)
    elif _count_alive(1) == 0:
        _end_round(false)


func _count_alive(team: int) -> int:
    var count := 0
    var roster: Variant = teams.get(team, [])
    for robot: Node in roster:
        if bool(robot.get("alive")):
            count += 1
    return count


func _total_hp(team: int) -> int:
    var total := 0
    var roster: Variant = teams.get(team, [])
    for robot: Node in roster:
        if bool(robot.get("alive")):
            total += int(robot.get("hp"))
    return total


func _end_round(player_won: bool) -> void:
    if round_over:
        return
    round_over = true
    if player_won:
        var reward := 50 if mode == "1v1" else 80
        GameData.add_coins(reward)
        result_label.text = "ПОБЕДА! +%d монет" % reward
        result_label.add_theme_color_override("font_color", Color(0.4, 0.9, 0.4))
    else:
        GameData.add_coins(10)
        result_label.text = "Поражение. +10 монет за участие"
        result_label.add_theme_color_override("font_color", Color(0.95, 0.5, 0.4))
    btn_lobby.visible = true
    get_tree().paused = true


func _end_round_by_time() -> void:
    var hp_team1 := _total_hp(1)
    var hp_team2 := _total_hp(2)
    if hp_team1 > hp_team2:
        _end_round(true)
    elif hp_team2 > hp_team1:
        _end_round(false)
    else:
        round_over = true
        GameData.add_coins(15)
        result_label.text = "Ничья! +15 монет"
        btn_lobby.visible = true
        get_tree().paused = true


func _go_to_lobby() -> void:
    get_tree().paused = false
    get_tree().change_scene_to_file("res://scenes/lobby.tscn")


## ---------- Камера ----------

func _update_camera() -> void:
    var target := _get_camera_target()
    if target == null or camera == null:
        return
    camera.position.x = lerpf(camera.position.x, target.global_position.x, 0.06)
    camera.position.z = lerpf(camera.position.z, target.global_position.z + 14.0, 0.06)


func _get_camera_target() -> Node3D:
    var roster: Variant = teams.get(1, [])
    for robot: Node in roster:
        if bool(robot.get("alive")):
            return robot as Node3D
    roster = teams.get(2, [])
    for robot: Node in roster:
        if bool(robot.get("alive")):
            return robot as Node3D
    return null
