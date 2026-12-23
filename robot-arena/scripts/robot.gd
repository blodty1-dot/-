extends CharacterBody3D
## Робот-боец: движение WASD, удар ЛКМ (проверка через Area3D), блок на F.
## CC0-модель Kenney дополняется примитивами брони и оружия. Используется для игрока и ботов ИИ.

signal died(robot: Node)
signal stats_changed(robot: Node)

const SPEED := 6.0
const BOT_SPEED_FACTOR := 0.85
const GRAVITY := 25.0
const BLOCK_FACTOR := 0.35
const ATTACK_RANGE_REACH := 1.7
const ROBOT_MODEL := preload("res://assets/models/character-robot.glb")
const ROBOT_TEXTURE := preload("res://assets/models/Textures/colormap.png")

var data: Dictionary = {}
var is_player := false
var team_id := 1
var alive := true
var hp: int = 100
var max_hp: int = 100
var attack_timer: float = 0.0
var blocking := false
## Ссылка на арену (Variant: арена определяет get_alive_enemies).
var arena: Variant = null

var _bot_block_timer: float = 0.0
var _bot_wants_block := false
var body_mat: StandardMaterial3D
var weapon_pivot: Node3D
var collision_shape: CollisionShape3D
var hit_area: Area3D


## Вызывается ареной ДО добавления в дерево.
func setup(robot_data: Dictionary, team: int, player_flag: bool, arena_ref: Variant) -> void:
    data = robot_data
    team_id = team
    is_player = player_flag
    arena = arena_ref


func _ready() -> void:
    hp = int(data.get("hp", 100))
    max_hp = int(data.get("max_hp", hp))

    var base_color: Color = Color(0.25, 0.55, 0.95) if team_id == 1 else Color(0.9, 0.3, 0.25)

    body_mat = StandardMaterial3D.new()
    body_mat.albedo_color = base_color.lightened(0.25)
    body_mat.albedo_texture = ROBOT_TEXTURE
    body_mat.metallic = 0.35
    body_mat.roughness = 0.45
    var model := ROBOT_MODEL.instantiate() as Node3D
    model.scale = Vector3.ONE * 2.5
    add_child(model)
    _apply_model_material(model, body_mat)

    var eye_mat := StandardMaterial3D.new()
    eye_mat.albedo_color = Color(1.0, 0.9, 0.2)
    eye_mat.emission_enabled = true
    eye_mat.emission = eye_mat.albedo_color
    _add_box(Vector3(0.35, 0.12, 0.06), Vector3(0, 1.78, -0.3), eye_mat)

    ## Видимая броня на модели робота.
    var armor_key := String(data.get("armor", "none"))
    if armor_key != "none":
        var armor_mat := StandardMaterial3D.new()
        match armor_key:
            "light":
                armor_mat.albedo_color = Color(0.72, 0.72, 0.78)
            "medium":
                armor_mat.albedo_color = Color(0.45, 0.48, 0.56)
            "heavy":
                armor_mat.albedo_color = Color(0.24, 0.25, 0.30)
            _:
                armor_mat.albedo_color = Color(0.8, 0.8, 0.8)
        _add_box(Vector3(1.0, 0.7, 0.72), Vector3(0, 1.05, 0), armor_mat)

    weapon_pivot = Node3D.new()
    weapon_pivot.position = Vector3(0.58, 1.2, -0.2)
    add_child(weapon_pivot)
    _build_weapon()

    collision_shape = CollisionShape3D.new()
    var body_box := BoxShape3D.new()
    body_box.size = Vector3(1.0, 2.0, 1.0)
    collision_shape.shape = body_box
    collision_shape.position = Vector3(0, 1.0, 0)
    add_child(collision_shape)

    hit_area = Area3D.new()
    hit_area.monitoring = true
    var area_shape_node := CollisionShape3D.new()
    var area_box := BoxShape3D.new()
    area_box.size = Vector3(1.9, 1.6, 1.5)
    area_shape_node.shape = area_box
    area_shape_node.position = Vector3(0, 1.0, -1.3)
    hit_area.add_child(area_shape_node)
    add_child(hit_area)


func _physics_process(delta: float) -> void:
    if not alive:
        return
    attack_timer = maxf(0.0, attack_timer - delta)
    blocking = false
    if is_player:
        _player_control()
    else:
        _bot_control(delta)
    if not is_on_floor():
        velocity.y -= GRAVITY * delta
    move_and_slide()


## ---------- Управление игрока ----------

func _player_control() -> void:
    var input_vec := Input.get_vector("move_left", "move_right", "move_forward", "move_back")
    var dir := Vector3(input_vec.x, 0.0, input_vec.y)
    blocking = Input.is_action_pressed("block")
    if Input.is_action_just_pressed("attack") and attack_timer <= 0.0:
        _attack()
    var speed := SPEED * (0.4 if blocking else 1.0)
    velocity.x = dir.x * speed
    velocity.z = dir.z * speed
    if dir.length_squared() > 0.01:
        rotation.y = lerp_angle(rotation.y, atan2(-dir.x, -dir.z), 0.25)


## ---------- ИИ бота ----------

func _bot_control(delta: float) -> void:
    var target := _find_target()
    if target == null:
        velocity.x = 0.0
        velocity.z = 0.0
        return
    var to_target: Vector3 = target.global_position - global_position
    to_target.y = 0.0
    var dist := to_target.length()
    rotation.y = lerp_angle(rotation.y, atan2(-to_target.x, -to_target.z), 0.2)

    _bot_block_timer -= delta
    if _bot_block_timer <= 0.0:
        _bot_block_timer = randf_range(1.0, 3.0)
        _bot_wants_block = randf() < 0.3
    blocking = _bot_wants_block and dist < 3.0

    if dist > ATTACK_RANGE_REACH:
        var dir := to_target.normalized()
        velocity.x = dir.x * SPEED * BOT_SPEED_FACTOR
        velocity.z = dir.z * SPEED * BOT_SPEED_FACTOR
    else:
        velocity.x = 0.0
        velocity.z = 0.0
        if attack_timer <= 0.0 and not blocking:
            _attack()


func _find_target() -> Node3D:
    if arena == null:
        return null
    var best: Node3D = null
    var best_dist := INF
    for enemy in arena.get_alive_enemies(team_id):
        var enemy_node := enemy as Node3D
        if enemy_node == null:
            continue
        var dist := global_position.distance_to(enemy_node.global_position)
        if dist < best_dist:
            best_dist = dist
            best = enemy_node
    return best


## ---------- Бой ----------

func _attack() -> void:
    var weapon := String(data.get("weapon", "fists"))
    var stats: Dictionary = GameData.WEAPON_STATS[weapon]
    attack_timer = float(stats["cooldown"])
    _swing_animation()
    var level := int(data.get("level", 1))
    var damage: float = float(stats["damage"]) * (1.0 + 0.1 * float(level - 1))
    for body: Node in hit_area.get_overlapping_bodies():
        if body == self or not body.has_method("take_damage"):
            continue
        if int(body.get("team_id")) == team_id:
            continue
        if not bool(body.get("alive")):
            continue
        body.call("take_damage", damage, self)


func take_damage(amount: float, _from: Node3D) -> void:
    if not alive:
        return
    if blocking:
        amount *= BLOCK_FACTOR
    var armor_key := String(data.get("armor", "none"))
    var protection: float = float(GameData.ARMOR_STATS[armor_key]["protection"])
    amount *= (1.0 - protection)
    hp -= int(ceil(amount))
    if hp <= 0:
        hp = 0
    stats_changed.emit(self)
    _flash_damage()
    if hp == 0:
        _die()


func _die() -> void:
    alive = false
    visible = false
    set_physics_process(false)
    if collision_shape != null:
        collision_shape.disabled = true
    died.emit(self)


## ---------- Визуальные эффекты ----------

func _flash_damage() -> void:
    if body_mat == null:
        return
    var original: Color = body_mat.albedo_color
    body_mat.albedo_color = Color(1.0, 0.25, 0.25)
    var tween := create_tween()
    tween.tween_property(body_mat, "albedo_color", original, 0.2)


func _swing_animation() -> void:
    if weapon_pivot == null:
        return
    var tween := create_tween()
    tween.tween_property(weapon_pivot, "rotation:x", -1.4, 0.08)
    tween.tween_property(weapon_pivot, "rotation:x", 0.0, 0.15)


## ---------- Построение модели ----------

func _apply_model_material(node: Node, material: Material) -> void:
    if node is MeshInstance3D:
        (node as MeshInstance3D).material_override = material
    for child in node.get_children():
        _apply_model_material(child, material)


func _add_box(size: Vector3, pos: Vector3, mat: StandardMaterial3D) -> MeshInstance3D:
    return _add_box_to(self, size, pos, mat)


func _add_box_to(parent: Node3D, size: Vector3, pos: Vector3, mat: StandardMaterial3D) -> MeshInstance3D:
    var mesh_instance := MeshInstance3D.new()
    var mesh := BoxMesh.new()
    mesh.size = size
    mesh.material = mat
    mesh_instance.mesh = mesh
    mesh_instance.position = pos
    parent.add_child(mesh_instance)
    return mesh_instance


func _build_weapon() -> void:
    var weapon := String(data.get("weapon", "fists"))
    match weapon:
        "fists":
            var mat := StandardMaterial3D.new()
            mat.albedo_color = Color(0.55, 0.55, 0.6)
            _add_box_to(weapon_pivot, Vector3(0.22, 0.22, 0.35), Vector3(0, 0, -0.2), mat)
        "blade":
            var mat := StandardMaterial3D.new()
            mat.albedo_color = Color(0.8, 0.84, 0.9)
            _add_box_to(weapon_pivot, Vector3(0.08, 0.1, 1.2), Vector3(0, 0, -0.6), mat)
        "hammer":
            var handle_mat := StandardMaterial3D.new()
            handle_mat.albedo_color = Color(0.35, 0.25, 0.15)
            _add_box_to(weapon_pivot, Vector3(0.1, 0.1, 1.0), Vector3(0, 0, -0.5), handle_mat)
            var head_mat := StandardMaterial3D.new()
            head_mat.albedo_color = Color(0.3, 0.3, 0.35)
            _add_box_to(weapon_pivot, Vector3(0.45, 0.45, 0.4), Vector3(0, 0, -1.05), head_mat)
        "drill":
            var mat := StandardMaterial3D.new()
            mat.albedo_color = Color(0.75, 0.65, 0.2)
            var drill := MeshInstance3D.new()
            var drill_mesh := CylinderMesh.new()
            drill_mesh.top_radius = 0.02
            drill_mesh.bottom_radius = 0.2
            drill_mesh.height = 0.9
            drill_mesh.material = mat
            drill.mesh = drill_mesh
            drill.position = Vector3(0, 0, -0.5)
            drill.rotation_degrees = Vector3(90, 0, 0)
            weapon_pivot.add_child(drill)
        _:
            var mat := StandardMaterial3D.new()
            mat.albedo_color = Color(0.55, 0.55, 0.6)
            _add_box_to(weapon_pivot, Vector3(0.22, 0.22, 0.35), Vector3(0, 0, -0.2), mat)
