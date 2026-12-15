"""Coordinate conversion between the local simulation and ROS map."""
from .demo import METRES


def world(cell):
    return [cell[0] * METRES - 60, 42 - cell[1] * METRES]


def ros_xy(point):
    return point[0] + 61.5, 43.5 - point[1]
